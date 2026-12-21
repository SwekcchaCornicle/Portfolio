import base64
import html
import json
import math
import re
from urllib.parse import quote, urljoin, urlsplit

import httpx
from bs4 import BeautifulSoup
from markdown_it import MarkdownIt
import nh3

from .extract import SECRET

MAX_README_LENGTH = 250000
MARKDOWN = MarkdownIt("commonmark", {"html": True}).enable(["table", "strikethrough"])
SAFE_TAGS = {
    "a", "b", "blockquote", "br", "caption", "code", "del", "details", "div",
    "em", "figcaption", "figure", "h1", "h2", "h3", "h4", "h5", "h6", "hr",
    "i", "img", "li", "ol", "p", "pre", "section", "span", "strong", "sub",
    "summary", "sup", "table", "tbody", "td", "th", "thead", "tr", "u", "ul",
}
SAFE_ATTRIBUTES = {
    "a": {"href", "title"},
    "h1": {"id"}, "h2": {"id"}, "h3": {"id"}, "h4": {"id"},
    "h5": {"id"}, "h6": {"id"},
    "img": {"alt", "height", "src", "title", "width"},
    "td": {"align"}, "th": {"align"},
}
BAD_IMAGE = re.compile(
    r"(?i)(?:badge|shield|avatar|favicon|logo|icon|tracking|pixel|analytics|gravatar|1x1)"
)
SCREENSHOT_IMAGE = re.compile(
    r"(?i)(?:screen[\s_-]?shot|application|dashboard|interface|\bapp\b|\bui\b|demo|builder|workspace|controls)"
)
ARCHITECTURE_IMAGE = re.compile(
    r"(?i)(?:architect(?:ure|ural)|system[\s_-]?design|data[\s_-]?flow|workflow|diagram)"
)


def get(url, xml=False):
    with httpx.stream("GET", url, timeout=15) as response:
        response.raise_for_status()
        data = bytearray()
        for chunk in response.iter_bytes():
            data.extend(chunk)
            if len(data) > 4000000:
                raise ValueError("Response too large")
        return BeautifulSoup(bytes(data), "xml") if xml else json.loads(data)


def absolute_url(base, value):
    value = html.unescape(str(value or "").strip())
    if not value or value.startswith(("data:", "javascript:", "vbscript:")):
        return ""
    resolved = urljoin(base, value.lstrip("/")) if value.startswith("/") and not value.startswith("//") else urljoin(base, value)
    parsed = urlsplit(resolved)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        return ""
    match = re.match(
        r"^https://github\.com/([\w-]+)/([\w.-]+)/blob/([^/]+)/(.+)$",
        resolved,
        re.I,
    )
    if match:
        owner, repository, branch, path = match.groups()
        return f"https://raw.githubusercontent.com/{owner}/{repository}/{branch}/{path}"
    return resolved


def image_is_suitable(image):
    src = image.get("src", "")
    description = " ".join(
        [src, image.get("alt", ""), image.get("title", "")]
    )
    if not src or BAD_IMAGE.search(description):
        return False
    dimensions = []
    for attribute in ("width", "height"):
        value = image.get(attribute, "0").strip()
        if value.endswith("%"):
            dimensions.append(0)
            continue
        try:
            dimensions.append(int(value))
        except ValueError:
            return False
    width, height = dimensions
    if (width and width <= 64) or (height and height <= 40):
        return False
    return True


def normalize_html_urls(source, base):
    soup = BeautifulSoup(source, "html.parser")
    for tag in soup.find_all(True):
        for attribute in ("src", "href"):
            if tag.get(attribute) and not (attribute == "href" and tag[attribute].startswith("#")):
                tag[attribute] = absolute_url(base, tag[attribute])
    return str(soup)


def render_readme(raw, base):
    tokens = MARKDOWN.parse(raw)
    for token in tokens:
        if token.type == "html_block":
            token.content = normalize_html_urls(token.content, base)
        if token.type != "inline":
            continue
        for child in token.children or []:
            if child.type == "image":
                child.attrSet("src", absolute_url(base, child.attrGet("src")))
            elif child.type == "link_open":
                href = child.attrGet("href")
                if href and not href.startswith("#"):
                    child.attrSet("href", absolute_url(base, href))
            elif child.type == "html_inline":
                child.content = normalize_html_urls(child.content, base)
    rendered = MARKDOWN.renderer.render(tokens, MARKDOWN.options, {})
    soup = BeautifulSoup(rendered, "html.parser")
    images = []
    for image in soup.find_all("img"):
        src = absolute_url(base, image.get("src") or image.get("data-src"))
        image["src"] = src
        image.attrs.pop("srcset", None)
        image.attrs.pop("data-src", None)
        if not image_is_suitable(image):
            image.decompose()
            continue
        images.append({"src": src, "alt": image.get("alt", "")})

    ids = set()
    for heading in soup.find_all(re.compile(r"^h[1-4]$")):
        base_id = re.sub(r"[^a-z0-9]+", "-", heading.get_text(" ", strip=True).lower()).strip("-")
        base_id = base_id or "section"
        heading_id = base_id
        suffix = 2
        while heading_id in ids:
            heading_id = f"{base_id}-{suffix}"
            suffix += 1
        ids.add(heading_id)
        heading["id"] = heading_id

    content = nh3.clean(
        str(soup),
        tags=SAFE_TAGS,
        attributes=SAFE_ATTRIBUTES,
        url_schemes={"http", "https", "mailto"},
        link_rel="noopener noreferrer",
    )
    clean_text = BeautifulSoup(content, "html.parser").get_text(" ", strip=True)
    description = next(
        (p.get_text(" ", strip=True) for p in soup.find_all("p")
         if len(p.get_text(" ", strip=True)) > 50),
        "",
    )
    if not description:
        description = clean_text[:500]
    return content, clean_text, description[:500], images


def github(repo):
    slug = urlsplit(repo).path.strip("/")
    if not re.fullmatch(r"[\w-]+/[\w.-]+", slug) or slug.endswith(("/.", "/..")):
        raise ValueError()
    data = get("https://api.github.com/repos/" + slug + "/readme")
    raw = base64.b64decode(data["content"]).decode("utf8")
    base = data["download_url"]
    raw = "\n".join(line for line in raw.splitlines() if not SECRET.search(line))
    raw = re.sub(r"<!--.*?-->", "", raw, flags=re.S)
    truncated = len(raw) > MAX_README_LENGTH
    raw = raw[:MAX_README_LENGTH]
    detail_html, _, description, images = render_readme(raw, base)
    preferred = [item for item in images if SCREENSHOT_IMAGE.search(item["alt"] + " " + item["src"])]
    architecture = [item for item in images if ARCHITECTURE_IMAGE.search(item["alt"] + " " + item["src"])]
    selected = preferred or architecture or images
    return dict(
        description=description,
        detail=raw,
        detail_html=detail_html,
        readme_images=images,
        readme_truncated=truncated,
        image=selected[0]["src"] if selected else "",
        imageAlt=selected[0]["alt"] if selected else "",
    )


def badges(slug):
    data = get(f"https://www.credly.com/users/{slug}/badges.json")
    for b in data["data"]:
        if not b.get("public") or b.get("is_private_badge"):
            continue
        t = b["badge_template"]
        url = "https://www.credly.com/badges/" + b["id"]
        yield dict(title=t["name"], description=t.get("description"), image=b.get("image_url") or t.get("image_url"),
                   issuer=b["issuer"]["summary"], date=b.get("issued_at_date"), credential=url, url=url)


def article(post, complete=False):
    if post.get("audience") != "everyone":
        return None
    canonical_url = post["canonical_url"]
    body = post.get("body_html") or ""
    soup = BeautifulSoup(body, "html.parser")
    for node in soup(["script", "style", "iframe", "object", "embed", "form", "input"]):
        node.decompose()
    for image in soup.find_all("img"):
        src = image.get("src") or image.get("data-src")
        if src:
            image["src"] = absolute_url(canonical_url, src)
        image.attrs.pop("srcset", None)
        image.attrs.pop("data-src", None)
    for anchor in soup.find_all("a", href=True):
        anchor["href"] = absolute_url(canonical_url, anchor["href"])
    content_html = nh3.clean(
        str(soup),
        tags=SAFE_TAGS,
        attributes=SAFE_ATTRIBUTES,
        url_schemes={"http", "https", "mailto"},
        link_rel="noopener noreferrer",
    )
    plain_text = BeautifulSoup(content_html, "html.parser").get_text(" ", strip=True)
    word_count = len(plain_text.split())
    slug = urlsplit(canonical_url).path.rstrip("/").split("/")[-1]
    return dict(
        title=post["title"],
        slug=slug,
        url=canonical_url,
        type="Substack",
        description=post.get("subtitle") or "",
        body=plain_text[:150000],
        content_html=content_html,
        excerpt=not complete,
        reading_time=max(1, math.ceil(word_count / 220)),
        image=post.get("cover_image") or "",
        date=(post.get("post_date") or "")[:10],
    )


def posts(profile, featured, errors):
    handle = re.fullmatch(r"/@([\w-]+)/?", urlsplit(profile).path)
    host = urlsplit(profile).hostname or ""
    if handle and host == "substack.com":
        host = handle[1] + ".substack.com"
    seen = set()
    for url in featured:
        match = re.fullmatch(r"https://substack.com/home/post/p-(\d+).*", url)
        if not match:
            continue
        try:
            post = get("https://substack.com/api/v1/posts/by-id/" + match[1])["post"]
            item = article(post, complete=bool(post.get("body_html")))
            if item:
                seen.add(item["url"])
                yield url, item
        except Exception:
            errors.add("articles")
    if not re.fullmatch(r"[\w-]+\.substack\.com", host):
        return
    try:
        feed = get(f"https://{host}/feed", xml=True)
        for entry in feed.find_all("item"):
            url = entry.link.get_text(strip=True)
            if url in seen:
                continue
            seen.add(url)
            body = entry.find("encoded")
            cover = entry.find("enclosure")
            preview = dict(title=entry.title.get_text(), canonical_url=url,
                           audience="everyone", body_html=body.get_text() if body else "",
                           cover_image=cover.get("url") if cover else "",
                           post_date="", subtitle="")
            item = None
            slug = urlsplit(url).path.rstrip("/").split("/")[-1]
            if re.fullmatch(r"[\w-]+", slug):
                try:
                    public_post = get(f"https://{host}/api/v1/posts/{slug}")
                    if public_post.get("audience") == "everyone" and public_post.get("body_html"):
                        item = article(public_post, complete=True)
                except (httpx.HTTPError, KeyError, ValueError):
                    errors.add("articles")
            yield url, item or article(preview)
    except Exception:
        errors.add("articles")
    cursor = ""
    for _ in range(100):
        suffix = "&cursor=" + quote(cursor, safe="") if cursor else ""
        page = get(f"https://{host}/api/v1/archive?sort=new&limit=12{suffix}")
        rows = page["posts"]
        for row in rows:
            if row["canonical_url"] in seen:
                continue
            seen.add(row["canonical_url"])
            if row.get("audience") != "everyone":
                continue
            try:
                if re.fullmatch(r"[\w-]+", row["slug"]):
                    row = get(f"https://{host}/api/v1/posts/{row['slug']}")
                    complete = True
            except Exception:
                errors.add("articles")
                complete = False
            else:
                complete = bool(row.get("body_html"))
            item = article(row, complete=complete)
            if item:
                yield item["url"], item
        if not page.get("nextCursor") or page["nextCursor"] == cursor:
            break
        cursor = str(page["nextCursor"])


def fetch(config):
    repos, credly, profile, featured = config
    result = {"projects": {}, "certificates": [], "articles": {}}
    errors = set()
    for repo in repos:
        try:
            result["projects"][repo] = github(repo)
        except Exception:
            errors.add("projects")
    match = re.fullmatch(r"https://(?:www\.)?credly.com/users/([\w-]+)(?:/badges)?/?", credly)
    if match:
        try:
            result["certificates"].extend(badges(match[1]))
        except Exception:
            errors.add("certificates")
    try:
        result["articles"].update(posts(profile, featured, errors))
    except Exception:
        errors.add("articles")
    for section, items in result.items():
        for key in reversed(list(items) if isinstance(items, dict) else list(range(len(items)))):
            if SECRET.search(json.dumps(items[key])):
                del items[key]
                errors.add(section)
    return result, sorted(errors)

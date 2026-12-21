"""Run after starting FastAPI, with Python Playwright installed."""
from playwright.sync_api import sync_playwright
import os
import tempfile
base = os.getenv("PORTFOLIO_URL", "http://127.0.0.1:8000")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"), headless=True, args=["--no-sandbox"])
    page = browser.new_page(viewport={"width":1440,"height":1000}, accept_downloads=True)
    errors=[]
    page.on("pageerror", lambda error:errors.append(str(error)))
    page.goto(base, wait_until="networkidle")
    profile = page.request.get(base+"/api/personal-info").json()
    projects = page.request.get(base+"/api/projects").json()
    routes = ["projects","resume","certificates","beyond","articles","painting","creator","family","creations","contact"]
    routes.extend("project/"+p["id"] for p in projects)
    assert page.locator("main h1").inner_text()
    page.evaluate("document.fonts.ready")
    page.screenshot(path=os.path.join(tempfile.gettempdir(),"portfolio-home-desktop.png"),full_page=True)
    page.locator("#chat-input").fill("What do you build?")
    page.locator("#chat-input").press("Enter")
    assert page.locator("#chat-log").get_by_text("Explore projects",exact=False).count() >= 1
    page.locator("#chat-input").fill("Will it rain tomorrow?")
    page.get_by_role("button",name="Send message").click()
    assert page.locator("#chat-log").get_by_text("can't help with unrelated requests",exact=False).is_visible()
    page.locator("#chat-input").fill("What is your private address?")
    page.get_by_role("button",name="Send message").click()
    assert page.locator("#chat-log").get_by_text(profile["chat"]["unknown_answer"],exact=False).is_visible()
    page.get_by_role("button",name="Clear conversation").click()
    assert page.locator("#suggestions").is_visible()
    for path in routes:
        page.goto(base+"/#"+path)
        page.wait_for_timeout(200)
        assert page.locator("main h1").count()==1, path
        assert not page.get_by_text("This page has moved").count(), path
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), path
    page.goto(base+"/#beyond");page.screenshot(path=os.path.join(tempfile.gettempdir(),"portfolio-beyond-desktop.png"),full_page=True)
    page.goto(base+"/#resume")
    cv = page.request.get(base+"/api/resume").json()
    assert page.locator("a[download]").count() == int(bool(cv["url"]))
    assert page.locator(".resume-pdf-frame").count() == int(bool(cv["url"]))
    if cv["url"]:
        assert page.locator(".resume-pdf-frame").get_attribute("src").startswith(cv["url"])
    for project in projects:
        page.goto(base+"/#project/"+project["id"])
        page.locator("#open-demo").click()
        assert page.locator("dialog a").get_attribute("href") == project["repo"]
        page.keyboard.press("Escape")
        assert not page.locator("dialog").is_visible()
    page.goto(base+"/#contact")
    page.locator("#contact-name").fill("Test Visitor")
    page.locator("#contact-email").fill("test@example.com")
    page.locator("#contact-message").fill("Hello from the smoke test.")
    page.locator("#contact-form button[type=submit]").click()
    assert page.locator("#result-label").is_visible()
    assert "Hello from the smoke test." in page.locator("#prepared-message").inner_text()
    page.screenshot(path=os.path.join(tempfile.gettempdir(),"portfolio-contact-desktop.png"),full_page=True)
    mobile=browser.new_page(viewport={"width":390,"height":844},is_mobile=True,has_touch=True,device_scale_factor=1)
    mobile.goto(base,wait_until="networkidle");mobile.evaluate("document.fonts.ready")
    mobile.screenshot(path=os.path.join(tempfile.gettempdir(),"portfolio-home-mobile.png"),full_page=True)
    assert mobile.evaluate("document.documentElement.scrollWidth <= innerWidth")
    mobile.get_by_role("button",name="Menu").click()
    mobile.get_by_role("navigation").get_by_role("link",name="Beyond tech").click()
    assert mobile.get_by_role("heading",name="The other side of me.").is_visible()
    assert mobile.get_by_role("button",name="Menu").get_attribute("aria-expanded")=="false"
    mobile.get_by_role("link",name="Painting").click()
    assert mobile.get_by_role("heading",name="Art in quiet moments.").is_visible()
    for p in routes:
        mobile.goto(base+"/#"+p);mobile.wait_for_timeout(100)
        assert mobile.evaluate("document.documentElement.scrollWidth <= innerWidth"), p
    assert not errors,errors
    browser.close()
    print("PASS: all routes, mobile menu, no horizontal overflow, profile-only chat, contact draft and résumé visibility.")

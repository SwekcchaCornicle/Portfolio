from typing import Literal
from pydantic import BaseModel, Field, HttpUrl, StrictBool, field_validator


class Publication(BaseModel):
    file: str = ""
    alt: str = ""
    publish: StrictBool = False


class Identity(BaseModel):
    display_name: str = Field(min_length=1)
    full_name: str
    professional_title: str
    headline: str
    introduction: str
    current_chapter: str = ""
    location: str = ""
    photo: Publication = Publication()


class Timeline(BaseModel):
    start_date: str
    end_date: str | None = None
    location: str = ""
    description: str = ""


class Experience(Timeline):
    company: str
    role: str
    highlights: list[str] = []


class Education(Timeline):
    institution: str
    degree: str


class Career(BaseModel):
    availability: str
    professional_summary: str
    preferred_roles: list[str] = []
    immediate_joiner: bool = False
    experience: list[Experience] = []
    education: list[Education] = []
    skill_groups: dict[str, list[str]] = {}
    resume: Publication = Publication()


class Family(BaseModel):
    publish: StrictBool = False
    public_story: str = ""
    approved_photo_files: list[str] = []


class Personal(BaseModel):
    about_me: str = ""
    hobbies: list[str] = []
    creative_interests: list[str] = []
    currently_learning: list[str] = []
    family: Family = Family()


class Contact(BaseModel):
    public_email: str = Field(default="", pattern=r"^(?:[^@\s?#]+@[^@\s?#]+\.[^@\s?#]+)?$")
    public_phone: str = ""
    linkedin_url: HttpUrl | Literal[""] = ""
    github_url: HttpUrl | Literal[""] = ""
    instagram_url: HttpUrl | Literal[""] = ""
    substack_url: HttpUrl | Literal[""] = ""
    credly_certifications_url: HttpUrl | Literal[""] = ""
    contact_note: str = ""


class Service(BaseModel):
    title: str
    description: str
    type: str


class Chat(BaseModel):
    display_name: str
    welcome_message: str
    unknown_answer: str
    suggested_questions: list[str]


class Github(BaseModel):
    owner: str = Field(pattern=r"^[\w-]+$")
    featured_repositories: list[str] = []
    exclude_repositories: list[str] = []


class Substack(BaseModel):
    featured_articles: list[HttpUrl] = []


class Sources(BaseModel):
    github: Github | None = None
    substack: Substack = Substack()


class Profile(BaseModel):
    schema_version: Literal[1]
    identity: Identity
    career: Career
    personal: Personal
    services: list[Service] = []
    chat: Chat
    contact: Contact
    sources: Sources = Sources()


class Highlight(BaseModel):
    title: str
    text: str


class Project(BaseModel):
    id: str = Field(pattern=r"^[a-zA-Z0-9_.-]+$")
    name: str = Field(min_length=1)
    repo: HttpUrl
    kind: str = "GitHub repository"
    description: str = ""
    detail: str = ""
    detail_html: str = ""
    readme_images: list[dict[str, str]] = []
    readme_truncated: bool = False
    stack: list[str] = []
    highlights: list[Highlight] = []
    image: str = ""
    imageAlt: str = ""
    imageCredit: str = ""
    publish: StrictBool = True

    @field_validator("repo")
    @classmethod
    def github_repository(cls, url):
        if url.scheme != "https" or url.host != "github.com" or len(url.path.strip("/").split("/")) != 2:
            raise ValueError("Expected a GitHub repository URL")
        return url


class Item(BaseModel):
    title: str = ""
    description: str = ""
    type: str = ""
    issuer: str = ""
    date: str = ""
    url: HttpUrl | Literal[""] = ""
    file: str = ""
    publish: StrictBool = True

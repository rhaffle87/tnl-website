"""Pydantic v2 models for lab content resources. Every TS interface in
frontend/src/lib/types/types.ts mirrors these — keep the two in sync in the same edit.

Dates are ISO strings (YYYY-MM-DD) for event/publication dates; created_at/updated_at
are aware UTC datetimes so JavaScript `new Date(...)` parses them correctly.
"""

import uuid
from datetime import datetime, timezone
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator, model_validator


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _uuid() -> str:
    return str(uuid.uuid4())


class MemberSocial(BaseModel):
    scholar: str | None = None
    sinta: str | None = None
    scopus: str | None = None
    orcid: str | None = None
    website: str | None = None
    instagram: str | None = None
    linkedin: str | None = None
    github: str | None = None
    cv_url: str | None = None


class MemberProject(BaseModel):
    title: str
    title_id: str | None = None
    year: str | None = None
    funding: str | None = None
    role: str | None = None
    role_id: str | None = None
    description: str | None = None
    description_id: str | None = None
    verified: bool = False
    verified_by: str | None = None
    verified_date: str | None = None


class Member(BaseModel):
    model_config = {"extra": "forbid"}
    id: str = Field(default_factory=_uuid)
    name: str
    title_prefix: str | None = None  # Dr., Prof., Dr.techn.
    role: str = "assistant"  # lecturer | researcher | assistant
    position: str | None = None  # coordinator | head | vice | staff | member
    position_label: str | None = None
    position_label_id: str | None = None
    division: str | None = None
    division_id: str | None = None
    batch: str | None = None  # e.g. 2025/2026
    bio: str | None = None
    bio_id: str | None = None
    email_public: str | None = None
    email_personal: str | None = None  # private
    phone: str | None = None  # private
    nim: str | None = None  # private
    birth_info: str | None = None  # private (TTL / place & date of birth)
    address: str | None = None  # private
    show_nim: bool = False
    show_personal_email: bool = False
    photo_url: str | None = None
    photo_alt: str | None = None
    expertise: list[str] = []
    social: MemberSocial = Field(default_factory=MemberSocial)
    projects: list[MemberProject] = []
    is_head: bool = False
    quote: str | None = None
    quote_id: str | None = None
    status: Literal["active", "alumni"] = "active"
    order: int = 0
    published: bool = True
    needs_review: bool = False
    issues: list[dict] = []
    created_at: datetime = Field(default_factory=now_utc)
    updated_at: datetime = Field(default_factory=now_utc)


class PostSEO(BaseModel):
    title: str | None = None
    description: str | None = None
    og_image_url: str | None = None


class Post(BaseModel):
    model_config = {"extra": "forbid"}
    id: str = Field(default_factory=_uuid)
    title: str
    title_id: str | None = None
    subtitle: str | None = None
    subtitle_id: str | None = None
    slug: str | None = None
    excerpt: str | None = None
    excerpt_id: str | None = None
    body: str = ""  # sanitized HTML
    body_id: str = ""
    category: str = "Announcement"
    tags: list[str] = []
    cover_url: str | None = None
    cover_alt: str | None = None
    hero_image: str | None = None
    hero_position: Literal["center", "top", "bottom"] = "center"
    portal_accent: Literal["sand", "sage", "pearl"] = "sand"
    gallery_images: list[str] = []
    source_url: str | None = None
    source_label: str | None = None
    featured: bool = False
    author: str | None = None
    status: str = "draft"  # draft | published
    published_at: datetime | None = None
    seo: PostSEO = Field(default_factory=PostSEO)
    needs_review: bool = False
    issues: list[dict] = []
    created_at: datetime = Field(default_factory=now_utc)
    updated_at: datetime = Field(default_factory=now_utc)

    @field_validator("published_at", mode="before")
    @classmethod
    def parse_published_at(cls, v: Any) -> Any:
        if v is None:
            return None
        if isinstance(v, str):
            val = v.strip()
            if not val:
                return None
            if len(val) == 10:
                try:
                    parsed = datetime.strptime(val, "%Y-%m-%d")
                    return parsed.replace(tzinfo=timezone.utc)
                except ValueError:
                    pass
        return v


class EventModule(BaseModel):
    title: str
    title_id: str | None = None
    detail: str | None = None
    detail_id: str | None = None
    date: str | None = None


class EventContact(BaseModel):
    name: str
    phone: str | None = None
    email: str | None = None


class FormField(BaseModel):
    type: str = "text"  # text | email | tel | nim | select | checkbox | textarea | file
    label: str
    label_id: str | None = None
    required: bool = False
    options: list[str] = []
    options_id: list[str] = []
    show_if_field: str | None = None  # label of the controlling field
    show_if_value: str | None = None
    section: Literal["auto", "details", "responses", "documents"] = "auto"


class MediaItem(BaseModel):
    url: str
    alt: str = ""


class AcceptedParticipant(BaseModel):
    model_config = {"extra": "forbid"}
    name: str
    nrp: str

    @field_validator("name", "nrp", mode="before")
    @classmethod
    def strip_fields(cls, v: Any) -> str:
        return str(v or "").strip()


class Event(BaseModel):
    model_config = {"extra": "forbid"}
    id: str = Field(default_factory=_uuid)
    title: str
    title_id: str | None = None
    slug: str | None = None
    type: str = "training"  # training | recruitment | workshop | practicum | social | open_house
    description: str = ""
    description_id: str = ""
    cover_image: str | None = None
    hero_image: str | None = None
    hero_position: Literal["center", "top", "bottom"] = "center"
    portal_accent: Literal["sand", "sage", "pearl"] = "sand"
    poster_urls: list[str] = []
    gallery_images: list[str] = []
    documentation: list[MediaItem] = []
    whatsapp_group_url: str = ""
    start_date: str | None = None  # YYYY-MM-DD
    end_date: str | None = None
    reg_open_date: str | None = None
    reg_close_date: str | None = None
    registration_deadline: str | None = None
    registration_extended_deadline: str | None = None
    registration_extended_note: str | None = None
    registration_extended_note_id: str | None = None
    registration_open: bool = True
    capacity: int = 0  # 0 = unlimited
    price: int = 0  # IDR, 0 = free
    location: str | None = None
    location_id: str | None = None
    modules: list[EventModule] = []
    contacts: list[EventContact] = []
    form_fields: list[FormField] = []
    announcement_enabled: bool = False
    announcement_title: str | None = None
    announcement_title_id: str | None = None
    announcement_intro: str | None = None
    announcement_intro_id: str | None = None
    announcement_accepted_headline: str | None = None
    announcement_accepted_headline_id: str | None = None
    announcement_accepted_subtitle: str | None = None
    announcement_accepted_subtitle_id: str | None = None
    announcement_accepted_message: str | None = None
    announcement_accepted_message_id: str | None = None
    announcement_rejected_headline: str | None = None
    announcement_rejected_headline_id: str | None = None
    announcement_rejected_subtitle: str | None = None
    announcement_rejected_subtitle_id: str | None = None
    announcement_rejected_message: str | None = None
    announcement_rejected_message_id: str | None = None
    announcement_whatsapp_url: str | None = None
    announcement_accepted_list: list[AcceptedParticipant] = []
    announcement_next_steps: list[EventModule] = []
    status: str = "draft"  # draft | published
    needs_review: bool = False
    issues: list[dict] = []
    created_at: datetime = Field(default_factory=now_utc)
    updated_at: datetime = Field(default_factory=now_utc)

    @field_validator("whatsapp_group_url", "announcement_whatsapp_url", mode="before")
    @classmethod
    def validate_whatsapp_group_url(cls, v: Any) -> str:
        if v is None:
            return ""
        val = str(v).strip()
        if not val:
            return ""
        if not val.startswith("https://"):
            raise ValueError("WhatsApp group URL must start with https://")
        return val

    @field_validator("registration_extended_deadline", mode="before")
    @classmethod
    def validate_extended_deadline_format(cls, v: Any) -> str | None:
        if v is None:
            return None
        val = str(v).strip()
        if not val:
            return None
        try:
            datetime.strptime(val, "%Y-%m-%d")
        except ValueError as exc:
            raise ValueError("registration_extended_deadline must use YYYY-MM-DD format") from exc
        return val

    @model_validator(mode="after")
    def validate_extended_deadline(self) -> "Event":
        if not self.registration_extended_deadline:
            return self
        original = (self.registration_deadline or self.reg_close_date or "").strip()
        if original and self.registration_extended_deadline <= original:
            raise ValueError("Extended registration deadline must be later than the original registration deadline.")
        return self


class Activity(BaseModel):
    model_config = {"extra": "forbid"}
    id: str = Field(default_factory=_uuid)
    title: str
    title_id: str | None = None
    category: str = "internal"  # social | internal | academic
    description: str = ""
    description_id: str = ""
    cover_image: str | None = None
    date: str | None = None
    images: list[MediaItem] = []
    gallery_images: list[str] = []
    order: int = 0
    published: bool = True
    needs_review: bool = False
    issues: list[dict] = []
    created_at: datetime = Field(default_factory=now_utc)
    updated_at: datetime = Field(default_factory=now_utc)


class Project(BaseModel):
    model_config = {"extra": "forbid"}
    id: str = Field(default_factory=_uuid)
    kind: str = "rd"  # rd (R&D project) | social (community project)
    title: str
    title_id: str | None = None
    year: str | None = None
    location: str | None = None
    location_id: str | None = None
    participants: str | None = None
    focus: str | None = None  # focus technology
    focus_id: str | None = None
    description: str = ""
    description_id: str = ""
    background: str = ""
    background_id: str | None = None
    modules: list[EventModule] = []
    impact: list[EventModule] = []
    images: list[MediaItem] = []
    cluster: str | None = None
    tags: list[str] = []
    is_testbed: bool = False
    status: str = "draft"
    verified: bool = False
    verified_by: str | None = None
    verified_date: str | None = None
    needs_review: bool = False
    issues: list[dict] = []
    created_at: datetime = Field(default_factory=now_utc)
    updated_at: datetime = Field(default_factory=now_utc)


class Publication(BaseModel):
    model_config = {"extra": "forbid"}
    id: str = Field(default_factory=_uuid)
    title: str
    title_id: str | None = None
    authors: str | None = None
    venue: str | None = None
    year: int | None = None
    ptype: str = "journal"  # journal | conference | book | other
    url: str | None = None
    doi: str | None = None
    abstract: str = ""
    abstract_id: str | None = None
    tags: list[str] = []
    linked_member_ids: list[str] = []
    status: str = "draft"
    needs_review: bool = False
    issues: list[dict] = []
    created_at: datetime = Field(default_factory=now_utc)
    updated_at: datetime = Field(default_factory=now_utc)

    @field_validator("doi", mode="before")
    @classmethod
    def normalize_doi(cls, v: Any) -> str | None:
        if v is None:
            return None
        val = str(v).strip().lower()
        return val or None


class Partner(BaseModel):
    model_config = {"extra": "forbid"}
    id: str = Field(default_factory=_uuid)
    name: str
    url: str | None = None
    logo_url: str | None = None
    category: str | None = None
    category_id: str | None = None
    order: int = 0
    published: bool = True
    needs_review: bool = False
    issues: list[dict] = []
    created_at: datetime = Field(default_factory=now_utc)
    updated_at: datetime = Field(default_factory=now_utc)

    @field_validator("category", "category_id", mode="before")
    @classmethod
    def normalize_optional_category(cls, v: Any) -> str | None:
        if v is None:
            return None
        val = str(v).strip()
        return val or None


class PracticumResource(BaseModel):
    id: str = Field(default_factory=_uuid)
    title: str
    title_id: str | None = None
    file_url: str
    file_type: str = "pdf"  # pdf | pkt | py | zip | docx | other
    size_bytes: int | None = None
    updated_at: datetime = Field(default_factory=now_utc)


class PracticumShift(BaseModel):
    id: str = Field(default_factory=_uuid)
    day: str  # Senin, Selasa, Rabu, Kamis, Jumat
    time_slot: str  # e.g. 08:00 - 10:00 WIB
    coordinator_name: str
    quota: int = 20
    room: str = "Ruang B-301"
    notes: str | None = None


class PracticumModule(BaseModel):
    model_config = {"extra": "forbid"}
    id: str = Field(default_factory=_uuid)
    code: str | None = None
    name: str
    name_id: str | None = None
    description: str = ""
    description_id: str = ""
    cover_image: str | None = None
    gallery_images: list[str] = []
    semester: str | None = None
    semester_id: str | None = None
    available_to_download: bool = False
    resources: list[PracticumResource] = []
    shifts: list[PracticumShift] = []
    order: int = 0
    published: bool = True
    needs_review: bool = False
    issues: list[dict] = []
    created_at: datetime = Field(default_factory=now_utc)
    updated_at: datetime = Field(default_factory=now_utc)


class Equipment(BaseModel):
    model_config = {"extra": "forbid"}
    id: str = Field(default_factory=_uuid)
    name: str
    name_id: str | None = None
    category: str = "server"  # server | sdr | networking | optical | test_tool | other | custom
    category_id: str | None = None
    specs: str = ""

    @field_validator("category", mode="before")
    @classmethod
    def clean_category(cls, v: Any) -> str:
        val = str(v or "").strip()
        return val or "other"

    @field_validator("category_id", mode="before")
    @classmethod
    def clean_category_id(cls, v: Any) -> str | None:
        if v is None:
            return None
        val = str(v).strip()
        return val or None
    specs_id: str | None = None
    photo_url: str | None = None
    photo_alt: str | None = None
    gallery_images: list[str] = []
    quantity: int = 1
    location: str = "Ruang B-301"
    location_id: str | None = None
    status: Literal["available", "in_use", "maintenance"] = "available"
    # Internal inventory fields (stripped from public responses)
    serial_number: str | None = None
    asset_code: str | None = None
    internal_notes: str | None = None
    order: int = 0
    published: bool = True
    needs_review: bool = False
    issues: list[dict] = []
    created_at: datetime = Field(default_factory=now_utc)
    updated_at: datetime = Field(default_factory=now_utc)


class BlockModel(BaseModel):
    id: str = Field(default_factory=_uuid)
    type: str
    props: dict[str, Any] = {}
    hidden: bool = False


class PageRevision(BaseModel):
    id: str = Field(default_factory=_uuid)
    saved_at: datetime = Field(default_factory=now_utc)
    saved_by: str = ""
    title: str = ""
    blocks: list[dict] = []


class PageDoc(BaseModel):
    model_config = {"extra": "forbid"}
    id: str = Field(default_factory=_uuid)
    slug: str
    title: str
    title_id: str | None = None
    meta_description: str | None = None
    meta_description_id: str | None = None
    blocks: list[BlockModel] = []
    status: str = "draft"  # draft | published
    is_system: bool = False
    revisions: list[PageRevision] = []
    needs_review: bool = False
    issues: list[dict] = []
    created_at: datetime = Field(default_factory=now_utc)
    updated_at: datetime = Field(default_factory=now_utc)


CONTENT_MODELS: dict[str, type[BaseModel]] = {
    "posts": Post,
    "members": Member,
    "events": Event,
    "activities": Activity,
    "projects": Project,
    "publications": Publication,
    "partners": Partner,
    "practicum": PracticumModule,
    "equipment": Equipment,
}

TITLE_FIELD: dict[str, str] = {
    "posts": "title", "members": "name", "events": "title", "activities": "title",
    "projects": "title", "publications": "title", "partners": "name", "practicum": "name",
    "equipment": "name",
}

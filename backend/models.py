"""Typed API models. User libraries and reading data remain in browser storage."""
from dataclasses import dataclass, asdict
from typing import Any


@dataclass(frozen=True)
class AppConfig:
    maxUploadBytes: int
    goalMinutes: int
    milestones: tuple[int, ...]
    allowedFormats: tuple[str, ...]

    def to_dict(self):
        return asdict(self)


@dataclass(frozen=True)
class BookImport:
    format: str
    size: int

    @classmethod
    def from_json(cls, data: Any):
        if not isinstance(data, dict):
            raise ValueError('A JSON object is required.')
        fmt, size = data.get('format'), data.get('size')
        if not isinstance(fmt, str) or type(size) is not int or size <= 0:
            raise ValueError('Provide a format and a positive file size in bytes.')
        return cls(fmt.upper(), size)

    def validate(self, policy: AppConfig):
        if self.format not in policy.allowedFormats:
            raise ValueError('Only PDF and TXT are supported.')
        if self.size > policy.maxUploadBytes:
            raise ValueError(f'File exceeds the {policy.maxUploadBytes // (1024 * 1024)} MB limit.')

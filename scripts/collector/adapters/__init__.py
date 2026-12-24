"""來源網站客製化擷取器（Adapter）擴充套件。"""

from .base import BaseSourceAdapter, DefaultSourceAdapter, FetchResult, get_adapter

__all__ = [
    "BaseSourceAdapter",
    "DefaultSourceAdapter",
    "FetchResult",
    "get_adapter",
]

from decimal import Decimal, InvalidOperation
import math
import re

# Commas are thousands separators, dots are decimal separators. Reject
# ambiguous alternative locales instead of silently changing their values.
_NUMBER = re.compile(r"[+-]?(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?|[+-]?\.[0-9]+(?:[eE][+-]?[0-9]+)?")
_CURRENCY = re.compile(r"^(?:PHP|USD|EUR|GBP|[\u20b1$\u20ac\u00a3])\s*", re.IGNORECASE)


def normalize_number(value: object) -> Decimal | None:
    if value is None or (isinstance(value, float) and math.isnan(value)):
        return None
    if isinstance(value, bool):
        raise ValueError("Boolean is not a number.")
    text = str(value).strip()
    if not text:
        return None
    negative = text.startswith("(") and text.endswith(")")
    if negative:
        text = text[1:-1].strip()
    text = _CURRENCY.sub("", text).strip()
    percent = text.endswith("%")
    if percent:
        text = text[:-1].strip()
    if not _NUMBER.fullmatch(text) or (negative and text.startswith(("+", "-"))):
        raise ValueError("Invalid number or unsupported numeric format.")
    try:
        number = Decimal(text.replace(",", ""))
        if not number.is_finite() or abs(number.adjusted()) > 308:
            raise ValueError("Number is outside the supported range.")
        if negative:
            number = -number
        return number / 100 if percent else number
    except InvalidOperation as error:
        raise ValueError("Invalid number.") from error

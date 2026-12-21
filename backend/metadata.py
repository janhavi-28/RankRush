"""Bounded website metadata fetches with DNS pinning and no private-network access."""

import base64
import http.client
import ipaddress
import socket
import ssl
from html.parser import HTMLParser
from io import BytesIO
from urllib.parse import urljoin, urlsplit, urlunsplit

from PIL import Image, ImageOps, UnidentifiedImageError

Image.MAX_IMAGE_PIXELS = 20_000_000


class FetchError(ValueError):
    pass


def normalize_url(value):
    try:
        parsed = urlsplit(value.strip())
        host = (parsed.hostname or "").encode("idna").decode("ascii").lower().rstrip(".")
        port = parsed.port
    except (ValueError, UnicodeError):
        raise FetchError("Enter a valid public HTTPS website URL.")
    if (
        parsed.scheme.lower() != "https"
        or not host
        or "." not in host
        or parsed.username
        or parsed.password
        or port not in (None, 443)
        or any(c.isspace() for c in value)
    ):
        raise FetchError("Enter a valid public HTTPS website URL.")
    try:
        ipaddress.ip_address(host)
    except ValueError:
        pass
    else:
        raise FetchError("Use a public website hostname, not an IP address.")
    canonical_host = host.removeprefix("www.")
    path = parsed.path or "/"
    path = path.rstrip("/") or "/"
    return urlunsplit(("https", canonical_host, path, "", ""))


def public_ip(host):
    try:
        addresses = {ipaddress.ip_address(info[4][0]) for info in socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)}
    except (OSError, ValueError):
        raise FetchError("This website could not be reached.")
    if not addresses or any(not address.is_global for address in addresses):
        raise FetchError("This website resolves to a restricted network address.")
    return str(sorted(addresses, key=lambda address: address.version)[0])


class PinnedHTTPS(http.client.HTTPSConnection):
    def __init__(self, host, address):
        super().__init__(host, port=443, timeout=5, context=ssl.create_default_context())
        self.address = address

    def connect(self):
        sock = socket.create_connection((self.address, 443), timeout=self.timeout)
        try:
            self.sock = self._context.wrap_socket(sock, server_hostname=self.host)
        except BaseException:
            sock.close()
            raise


def fetch(url, limit, redirects=3):
    for _ in range(redirects + 1):
        normalize_url(url)
        parsed = urlsplit(url)
        host = parsed.hostname.encode("idna").decode("ascii")
        conn = PinnedHTTPS(host, public_ip(host))
        try:
            path = (parsed.path or "/") + (("?" + parsed.query) if parsed.query else "")
            conn.request("GET", path, headers={"Host": host, "User-Agent": "RankRushMetadata/1.0", "Accept-Encoding": "identity"})
            response = conn.getresponse()
            if response.status in (301, 302, 303, 307, 308):
                location = response.getheader("Location", "")
                if not location:
                    raise FetchError("Website redirected without a destination.")
                url = urljoin(url, location)
                continue
            if response.status >= 400:
                raise FetchError("Website is unavailable (HTTP %s)." % response.status)
            if response.status < 200 or response.status >= 300:
                raise FetchError("Website returned an unexpected response.")
            length = response.getheader("Content-Length")
            if length:
                try:
                    if int(length) > limit:
                        raise FetchError("Website response is too large.")
                except ValueError:
                    raise FetchError("Website returned an invalid response size.")
            body = response.read(limit + 1)
            if len(body) > limit:
                raise FetchError("Website response is too large.")
            return url, response.getheader("Content-Type", ""), body
        except (OSError, http.client.HTTPException, ssl.SSLError) as exc:
            raise FetchError("This website could not be reached.") from exc
        finally:
            conn.close()
    raise FetchError("Website redirected too many times.")


class Tags(HTMLParser):
    def __init__(self):
        super().__init__()
        self.values = {}
        self.in_title = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "title":
            self.in_title = True
        if tag == "meta":
            key = (attrs.get("property") or attrs.get("name") or "").lower()
            if key and attrs.get("content"):
                self.values.setdefault(key, attrs["content"].strip())
        if tag == "link" and "icon" in (attrs.get("rel") or "").lower():
            self.values.setdefault("icon", attrs.get("href", ""))

    def handle_endtag(self, tag):
        if tag == "title":
            self.in_title = False

    def handle_data(self, data):
        if self.in_title and data.strip():
            self.values.setdefault("title", data.strip())


def image_data(url, size):
    _, content_type, body = fetch(url, 1_500_000)
    if not content_type.lower().startswith(("image/jpeg", "image/png", "image/webp")):
        return ""
    try:
        with Image.open(BytesIO(body)) as source:
            source.thumbnail((size, size))
            canvas = Image.new("RGB", source.size, "white")
            canvas.paste(ImageOps.exif_transpose(source).convert("RGB"))
            output = BytesIO()
            canvas.save(output, "JPEG", quality=78, optimize=True)
            return "data:image/jpeg;base64," + base64.b64encode(output.getvalue()).decode("ascii")
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        return ""


def inspect(url):
    final, content_type, body = fetch(url, 600_000)
    if "html" not in content_type.lower():
        return dict(url=final, name="", tagline="", description="", logo="", shot="")
    tags = Tags()
    tags.feed(body.decode("utf-8", errors="replace"))
    values = tags.values
    name = values.get("og:site_name") or values.get("og:title") or values.get("title") or ""
    description = values.get("og:description") or values.get("description") or values.get("twitter:description") or ""
    image_url = values.get("og:image") or values.get("twitter:image") or ""
    icon_url = values.get("icon") or "/favicon.ico"
    def safe_image(candidate, size):
        if not candidate:
            return ""
        try:
            return image_data(urljoin(final, candidate), size)
        except FetchError:
            return ""
    shot = safe_image(image_url, 1200)
    logo = safe_image(icon_url, 200)
    return dict(url=final, name=name[:48], tagline=description[:110], description=description[:1600], logo=logo, shot=shot)

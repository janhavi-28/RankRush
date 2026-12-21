import socket
import unittest
from unittest.mock import patch

from backend import metadata


class MetadataSafety(unittest.TestCase):
    def test_url_normalization_and_rejection(self):
        self.assertEqual(metadata.normalize_url("https://WWW.Example.org/path/?utm=x#part"), "https://example.org/path")
        for url in ("http://example.org", "https://localhost/", "https://127.0.0.1/", "https://user:pass@example.org/", "https://example.org:8443/"):
            with self.assertRaises(metadata.FetchError):
                metadata.normalize_url(url)

    def test_private_and_mixed_dns_rejected(self):
        private = [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("127.0.0.1", 443))]
        mixed = private + [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("8.8.8.8", 443))]
        for addresses in (private, mixed):
            with patch.object(metadata.socket, "getaddrinfo", return_value=addresses):
                with self.assertRaises(metadata.FetchError):
                    metadata.public_ip("example.org")

    def test_unsafe_redirect_is_not_followed(self):
        with patch.object(metadata, "public_ip", return_value="8.8.8.8"), patch.object(metadata, "PinnedHTTPS") as conn:
            response = conn.return_value.getresponse.return_value
            response.status = 302
            response.getheader.return_value = "https://127.0.0.1/private"
            with self.assertRaises(metadata.FetchError):
                metadata.fetch("https://example.org", 1000)
            self.assertEqual(conn.call_count, 1)

    def test_metadata_fallback_without_tags(self):
        with patch.object(metadata, "fetch", return_value=("https://example.org/", "text/plain", b"hello")):
            self.assertEqual(metadata.inspect("https://example.org/")["name"], "")

    def test_extracts_open_graph_and_icon(self):
        html = b'<title>Fallback</title><meta property="og:site_name" content="Example Studio"><meta property="og:description" content="A useful online product"><meta property="og:image" content="/social.png"><link rel="icon" href="/icon.png">'
        with patch.object(metadata, "fetch", return_value=("https://example.org/", "text/html", html)), patch.object(metadata, "image_data", side_effect=lambda url, size: f"image:{url}:{size}"):
            result = metadata.inspect("https://example.org/")
        self.assertEqual(result["name"], "Example Studio")
        self.assertEqual(result["description"], "A useful online product")
        self.assertEqual(result["shot"], "image:https://example.org/social.png:1200")
        self.assertEqual(result["logo"], "image:https://example.org/icon.png:200")

"""Audit public FreeResourceAtlas pages and emit a machine-readable daily baseline."""
from concurrent.futures import ThreadPoolExecutor
from collections import Counter
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit, urldefrag
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.error import HTTPError, URLError
from xml.etree import ElementTree
import argparse
import datetime
import json
import re
import sys

ORIGIN = "https://freeresourceatlas.com"
HOST = urlsplit(ORIGIN).hostname
PRIVATE = re.compile(r"^/(?:admin|api|preview)(?:/|$)")
EMAIL_PROTECTION = "/cdn-cgi/l/email-protection"
PRIORITY = ("/", "/guides", "/blog", "/templates", "/sources")
REDIRECTS = {301, 302, 303, 307, 308}
AGENT = "FreeResourceAtlas-SEO-Audit/1.0"

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

class Document(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links, self.canonicals, self.alternates, self.directives = [], [], [], []
        self.meta = {}
        self.title, self.lang = "", ""
        self.in_title = False

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        href = attributes.get("href") or ""
        name = (attributes.get("name") or attributes.get("property") or "").lower()
        relation = (attributes.get("rel") or "").lower().split()
        if tag == "html":
            self.lang = attributes.get("lang") or ""
        elif tag == "title":
            self.in_title = True
        elif tag == "a" and href:
            self.links.append(href)
        elif tag == "link":
            if "canonical" in relation:
                self.canonicals.append(href)
            if "alternate" in relation and attributes.get("hreflang"):
                self.alternates.append((attributes["hreflang"].lower(), href))
        elif tag == "meta" and name:
            value = attributes.get("content") or ""
            self.meta[name] = value
            if name in ("robots", "googlebot", "bingbot", "oai-searchbot"):
                self.directives.append(value)

    def handle_endtag(self, tag):
        if tag == "title":
            self.in_title = False

    def handle_data(self, data):
        if self.in_title:
            self.title += data

def get(url):
    status = 0
    for _ in range(2):
        try:
            response = build_opener(NoRedirect).open(Request(url, headers={"User-Agent": AGENT}), timeout=18)
        except HTTPError as error:
            response = error
        except (OSError, URLError):
            continue
        try:
            with response:
                status = response.status
                headers = {key.lower(): response.headers.get_all(key) for key in response.headers}
                if status != 429 and status < 500:
                    body = response.read(8 * 1024 * 1024 + 1)
                    if len(body) <= 8 * 1024 * 1024:
                        return status, headers, body
                    return 0, headers, b""
        except OSError:
            continue
    return status, {}, b""

def public_link(link, source):
    try:
        url = urldefrag(urljoin(source, link))[0]
        parts = urlsplit(url)
        if parts.netloc.lower() in (HOST, "www." + HOST) and parts.scheme in ("http", "https") and not PRIVATE.match(parts.path) and parts.path != EMAIL_PROTECTION:
            return url
    except ValueError:
        pass
    return None

def location(url, headers):
    return urljoin(url, headers.get("location", [""])[0])

def inspect_link(url, fetch):
    visited = set()
    current = url
    for _ in range(6):
        if current in visited:
            break
        visited.add(current)
        status, headers, _ = fetch(current)
        if status not in REDIRECTS:
            return status, current
        target = public_link(location(current, headers), current)
        if not target:
            return status, location(current, headers)
        current = target
    return 0, current

def audit(fetch=get):
    findings, reviews, sitemap_files, pages = [], [], set(), set()
    sitemap = ORIGIN + "/sitemap.xml"
    stack = [sitemap]
    while stack:
        url = stack.pop()
        if url in sitemap_files:
            continue
        sitemap_files.add(url)
        status, _, data = fetch(url)
        if status != 200:
            findings.append([url, "Sitemap HTTP " + str(status)])
            continue
        try:
            xml = ElementTree.fromstring(data)
            kind = xml.tag.rsplit("}", 1)[-1]
            if kind not in ("sitemapindex", "urlset"):
                raise ValueError("Unexpected sitemap root")
            for node in xml.findall("./*/{*}loc"):
                entry = (node.text or "").strip()
                if public_link(entry, url) != entry or not entry.startswith(ORIGIN + "/") or urlsplit(entry).query:
                    findings.append([url, "Invalid sitemap entry: " + entry])
                elif kind == "sitemapindex":
                    stack.append(entry)
                elif entry in pages:
                    findings.append([entry, "Duplicate sitemap URL"])
                else:
                    pages.add(entry)
        except (ValueError, ElementTree.ParseError) as error:
            findings.append([url, str(error)])

    robots = ORIGIN + "/robots.txt"
    status, _, data = fetch(robots)
    rules = data.decode("utf-8", "replace")
    if status != 200 or not re.search(r"(?im)^sitemap:\s*" + re.escape(sitemap) + r"\s*$", rules):
        findings.append([robots, "Missing crawlable sitemap declaration (HTTP " + str(status) + ")"])
    groups = []
    agents, directives = [], []
    for line in rules.splitlines():
        name, sep, value = line.split("#", 1)[0].partition(":")
        if not sep:
            continue
        name, value = name.strip().lower(), value.strip()
        if name == "user-agent":
            if directives:
                groups.append((agents, directives))
                agents, directives = [], []
            agents.append(value.lower())
        elif name in ("allow", "disallow") and agents and value:
            directives.append((name, value))
    groups.append((agents, directives))
    exclusions = Counter()
    for bot in ("googlebot", "bingbot", "oai-searchbot"):
        matching = [(len(agent), rules) for agents, rules in groups for agent in agents if agent == "*" or agent in bot]
        if not matching:
            continue
        best = max(length for length, _ in matching)
        selected = [(name, value, re.compile("^" + re.escape(value.removesuffix("$")).replace(r"\*", ".*") + ("$" if value.endswith("$") else ""))) for length, rules in matching if length == best for name, value in rules]
        for page in sorted(pages):
            path = urlsplit(page).path
            applicable = [(len(value.rstrip("$")), name == "allow") for name, value, pattern in selected if pattern.search(path)]
            if applicable and not max(applicable)[1]:
                exclusions[bot] += 1
                findings.append([page, "Sitemap URL blocked for " + bot])

    for path in PRIORITY:
        if ORIGIN + path not in pages:
            findings.append([ORIGIN + path, "Priority page missing from sitemap"])

    def read_page(url):
        status, headers, data = fetch(url)
        page = Document()
        if status == 200 and "text/html" in headers.get("content-type", [""])[0]:
            page.feed(data.decode("utf-8", "replace"))
        return url, status, headers, page

    edges, destinations, locales = {}, {}, {}
    with ThreadPoolExecutor(max_workers=6) as pool:
        for url, status, headers, page in pool.map(read_page, sorted(pages)):
            if status != 200:
                findings.append([url, "Canonical URL HTTP " + str(status)])
                continue
            if page.canonicals != [url]:
                findings.append([url, "Expected one self-canonical, found " + repr(page.canonicals)])
            if not page.title.strip():
                findings.append([url, "Missing HTML title"])
            for field in ("description", "og:title", "og:description"):
                if not page.meta.get(field):
                    reviews.append([url, "Missing " + field])
            if not page.lang:
                findings.append([url, "Missing page language"])
            for value in page.directives + headers.get("x-robots-tag", []):
                if re.search(r"\b(?:noindex|none)\b", value, re.I):
                    findings.append([url, "Excluding robots directive: " + value])
                if re.search(r"\b(?:nosnippet|max-snippet\s*:\s*0)\b", value, re.I):
                    reviews.append([url, "Snippet restricted: " + value])
            edges[url] = set(filter(None, (public_link(link, url) for link in page.links)))
            for link in sorted(edges[url] - pages):
                destinations.setdefault(link, url)
            if page.alternates:
                locales[url] = [(lang, public_link(target, url)) for lang, target in page.alternates]
                if len({lang for lang, _ in page.alternates}) != len(page.alternates):
                    findings.append([url, "Duplicate hreflang code"])

        for url, alternatives in locales.items():
            for lang, target in alternatives:
                if target not in locales or url not in {link for _, link in locales[target]}:
                    findings.append([url, "Nonreciprocal or noncanonical hreflang " + lang + ": " + str(target)])

        llms = ORIGIN + "/llms.txt"
        status, headers, data = fetch(llms)
        llms_links = set()
        if status != 200 or not headers.get("content-type", [""])[0].startswith("text/plain"):
            findings.append([llms, "Expected a text discovery document (HTTP " + str(status) + ")"])
        else:
            for target in re.findall(r"\]\((https?://[^)\s]+)\)", data.decode("utf-8", "replace")):
                link = public_link(target, llms)
                if link and link not in pages:
                    destinations.setdefault(link, llms)
                    llms_links.add(link)

        for url, (status, final) in zip(destinations, pool.map(lambda url: inspect_link(url, fetch), destinations)):
            if not 200 <= status < 300:
                findings.append([url, "Linked from " + destinations[url] + " → HTTP " + str(status) + " at " + final])
            elif url in llms_links:
                reviews.append([url, "Discovery file points outside the canonical sitemap; review intended eligibility"])

    reachable, queue = set(), [ORIGIN + "/"]
    while queue:
        url = queue.pop()
        if url in reachable or url not in edges:
            continue
        reachable.add(url)
        queue.extend((edges[url] & pages) - reachable)
    for url in sorted(pages - reachable):
        findings.append([url, "Unreachable directly through the canonical HTML link graph"])

    missing = ORIGIN + "/atlas-seo-audit-nonexistent-62f347"
    if fetch(missing)[0] != 404:
        findings.append([missing, "Missing-page control should return 404"])
    for url in ("http://" + HOST + "/guides", "https://www." + HOST + "/guides"):
        status, headers, _ = fetch(url)
        if status not in (301, 308) or location(url, headers) != ORIGIN + "/guides":
            findings.append([url, "Expected a direct permanent HTTPS canonical redirect (HTTP " + str(status) + ")"])

    return {
        "observed_at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
        "sitemaps": sorted(sitemap_files),
        "canonical_urls": len(pages),
        "reachable_canonical_urls": len(reachable),
        "additional_internal_destinations": len(destinations),
        "localized_pages": len(locales),
        "robots_exclusions": dict(exclusions),
        "findings": findings,
        "reviews": reviews,
    }

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--strict", action="store_true", help="Exit 1 if the audit identifies defects.")
    args = parser.parse_args()
    result = audit()
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return int(args.strict and bool(result["findings"]))

if __name__ == "__main__":
    sys.exit(main())

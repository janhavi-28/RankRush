import re
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(r"D:\Projects\RankRush")
LOG = ROOT / "runtime" / "server-feature.out.log"
ORIGIN = "http://127.0.0.1:8000"


def code_for(email):
    pattern = rf"Local RankRush login for {re.escape(email)}: (\d{{6}})"
    for _ in range(80):
        found = re.findall(pattern, LOG.read_text(errors="replace"))
        if found:
            return found[-1]
        time.sleep(0.1)
    raise AssertionError("No local code for " + email)


def signin(page, email, name, start="List product"):
    page.get_by_role("button", name=start, exact=True).click()
    dialog = page.locator("dialog[open]")
    dialog.get_by_label("Email").fill(email)
    dialog.get_by_placeholder("Your name").fill(name)
    dialog.get_by_role("button", name="Get local sign-in code").click()
    dialog.get_by_label("Sign-in code").fill(code_for(email))
    dialog.get_by_role("button", name="Sign in", exact=True).click()
    return page.locator("dialog[open]")


def publish(dialog, url, name):
    dialog.get_by_label("Product website URL").fill(url)
    dialog.get_by_role("button", name="Fetch website details").click()
    dialog.get_by_label("Product name").wait_for()
    dialog.get_by_label("Product name").fill(name)
    dialog.get_by_label("Tagline").fill("A browser-tested product for RankRush")
    dialog.get_by_label("Description").fill("This product was published in the end-to-end browser walkthrough.")
    dialog.locator("input[type=checkbox]").check()
    dialog.get_by_role("button", name="Preview listing").click()
    dialog.get_by_role("button", name="Publish Product").click()
    dialog.wait_for(state="hidden", timeout=15000)


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe", headless=True, args=["--disable-gpu", "--disable-gpu-sandbox", "--disable-features=Vulkan", "--use-gl=swiftshader"])
    errors = []
    owner_ctx = browser.new_context(viewport={"width": 1366, "height": 900}, permissions=["clipboard-read", "clipboard-write"])
    owner = owner_ctx.new_page()
    owner.on("pageerror", lambda error: errors.append(str(error)))
    owner.goto(ORIGIN, wait_until="networkidle")
    dialog = signin(owner, "browser-builder@example.org", "Browser Builder")
    publish(dialog, "https://www.python.org/", "Browser Python Project")
    owner.get_by_role("heading", name="Browser Python Project").wait_for()
    owner.get_by_role("button", name="Share & Climb").click()
    share = owner.locator("dialog[open]")
    assert share.locator(".share-row").count() == 5
    share.locator(".share-row").filter(has_text="X").first.get_by_role("button", name="Copy link").click()
    link = owner.evaluate("navigator.clipboard.readText()")
    assert "/p/" in link and "?ref=" in link
    share.get_by_role("button", name="Close").click()
    product_id = link.split("/p/")[1].split("?")[0]

    guest_ctx = browser.new_context(viewport={"width": 390, "height": 844})
    guest = guest_ctx.new_page()
    guest.on("pageerror", lambda error: errors.append(str(error)))
    guest.goto(link, wait_until="networkidle")
    guest.get_by_role("heading", name="Browser Python Project").wait_for()
    guest.reload(wait_until="networkidle")
    guest.get_by_role("button", name="Sign in to review").click()
    signin_dialog = guest.locator("dialog[open]")
    signin_dialog.get_by_label("Email").fill("browser-visitor@example.org")
    signin_dialog.get_by_placeholder("Your name").fill("Browser Visitor")
    signin_dialog.get_by_role("button", name="Get local sign-in code").click()
    signin_dialog.get_by_label("Sign-in code").fill(code_for("browser-visitor@example.org"))
    signin_dialog.get_by_role("button", name="Sign in", exact=True).click()
    guest.locator("dialog[open]").get_by_label("Review").fill("A useful test listing.")
    guest.locator("dialog[open]").get_by_role("button", name="Save review").click()
    guest.locator("dialog[open]").get_by_label("What concerns you?").fill("Please check this listing during moderation.")
    guest.locator("dialog[open]").get_by_role("button", name="Send report").click()
    guest.locator("dialog[open]").get_by_role("button", name="Close").click()
    guest.get_by_role("button", name="List product").click()
    publish(guest.locator("dialog[open]"), "https://www.python.org/about/", "Browser Visitor Project")
    dims = guest.evaluate("({inner:innerWidth,scroll:document.documentElement.scrollWidth})")
    assert dims["inner"] == 390 and dims["scroll"] <= 390, dims
    guest.screenshot(path=str(ROOT / "runtime" / "feature-mobile.png"), full_page=True)

    owner.get_by_role("button", name="Dashboard").click()
    owner.get_by_text("18", exact=True).first.wait_for(timeout=15000)
    for _ in range(16):
        context = browser.new_context(viewport={"width": 390, "height": 844})
        page = context.new_page()
        page.goto(link, wait_until="networkidle")
        page.locator("dialog[open]").get_by_role("heading", name="Browser Python Project").wait_for()
        context.close()
    owner.get_by_role("button", name="Rewards", exact=True).click()
    owner.get_by_role("heading", name="50 points available").wait_for(timeout=15000)
    owner.get_by_role("button", name="Unlock for 50 points").click()
    owner.get_by_text("Active until").wait_for()
    owner.get_by_role("button", name="Dashboard").click()
    owner.get_by_role("heading", name="Browser Python Project").wait_for()
    assert owner.evaluate("document.documentElement.scrollWidth <= innerWidth")
    owner.screenshot(path=str(ROOT / "runtime" / "feature-desktop.png"), full_page=True)
    assert not errors, errors
    print("BROWSER E2E PASSED", product_id, "mobile", dims, "errors", errors)
    browser.close()

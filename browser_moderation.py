import re
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

log = Path(r"D:\Projects\RankRush\runtime\server-feature.out.log")
email = "journey-reviewer@example.org"
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe", headless=True, args=["--disable-gpu", "--disable-gpu-sandbox", "--disable-features=Vulkan", "--use-gl=swiftshader"])
    page = browser.new_page(viewport={"width": 1366, "height": 900})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto("http://127.0.0.1:8000/", wait_until="networkidle")
    page.get_by_role("button", name="Sign in", exact=True).click()
    dialog = page.locator("dialog[open]")
    dialog.get_by_label("Email").fill(email)
    dialog.get_by_role("button", name="Get local sign-in code").click()
    for _ in range(60):
        found = re.findall(r"Local RankRush login for journey-reviewer@example.org: (\d{6})", log.read_text(errors="replace"))
        if found:
            break
        time.sleep(0.1)
    assert found
    dialog.get_by_label("Sign-in code").fill(found[-1])
    dialog.get_by_role("button", name="Sign in", exact=True).click()
    page.get_by_role("button", name="Reports", exact=True).click()
    page.get_by_role("heading", name="Browser Python Project").wait_for()
    panel = page.locator("form.panel").filter(has_text="Browser Python Project")
    panel.get_by_label("Reason").fill("Reviewed the local browser test listing.")
    panel.get_by_role("button", name="Dismiss reports").click()
    page.get_by_text("No open product reports.").wait_for()
    assert not errors, errors
    print("BROWSER MODERATION PASSED; reports dismissed; errors", errors)
    browser.close()

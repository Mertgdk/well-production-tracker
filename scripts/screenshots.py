"""README ekran görüntülerini çalışan Docker ortamından (http://localhost:8080) alır.

Kullanım: python scripts/screenshots.py [base_url]
Gereken: pip install playwright && python -m playwright install chromium
"""
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8080"
OUT = Path(__file__).resolve().parent.parent / "docs" / "screenshots"
OUT.mkdir(parents=True, exist_ok=True)


def shot(page, name):
    page.wait_for_load_state("networkidle")
    page.wait_for_timeout(800)  # grafikler ve harita karoları yerleşsin
    page.screenshot(path=str(OUT / f"{name}.png"))
    print("saved", name)


with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 1440, "height": 900}, color_scheme="light")

    page.goto(f"{BASE}/login")
    shot(page, "01-login")

    page.get_by_role("button", name="Mühendis").click()
    page.wait_for_url(f"{BASE}/")
    shot(page, "02-dashboard")

    page.goto(f"{BASE}/wells/4")
    page.get_by_text("Petrol üretimi, azalım eğrisi ve tahmin").wait_for()
    shot(page, "03-well-detail")

    page.goto(f"{BASE}/wells")
    page.locator("label", has_text="Harita").click()
    shot(page, "04-wells-map")

    page.goto(f"{BASE}/maintenance")
    page.get_by_text("Kaynak").wait_for()
    shot(page, "05-maintenance")

    page.get_by_role("button", name="Rota oluştur").click()
    page.get_by_role("button", name="Hesapla").click()
    page.get_by_text("Toplam mesafe").wait_for()
    shot(page, "06-route")

    page.keyboard.press("Escape")
    page.get_by_role("button", name="Yeni talep").click()
    page.get_by_label("Başlık").fill("ESP pompasında aşırı ısınma")
    shot(page, "07-new-request")

    dark = browser.new_page(viewport={"width": 1440, "height": 900}, color_scheme="dark")
    dark.goto(f"{BASE}/login")
    dark.get_by_role("button", name="Yönetici").click()
    dark.wait_for_url(f"{BASE}/")
    shot(dark, "08-dashboard-dark")

    mobile = browser.new_page(viewport={"width": 390, "height": 844}, color_scheme="light")
    mobile.goto(f"{BASE}/login")
    mobile.get_by_role("button", name="Teknisyen").click()
    mobile.wait_for_url(f"{BASE}/")
    shot(mobile, "09-mobile")

    browser.close()

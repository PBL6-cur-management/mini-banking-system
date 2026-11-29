"""Browser smoke checks and desktop/mobile evidence for MiniBank.

Requires `pip install playwright` and installed Edge/Chrome. Set BANK_BROWSER to
an executable path when Edge is not in its standard Windows location.
Run scripts/verify.py first, then set BANK_FIXTURE_EMAIL to the generated
verify-<fixture run>-0@example.test account for populated receipt coverage.
Run while the Compose stack is stable (not during verify.py --faults).
"""
import json
import os
import hashlib
from datetime import datetime, timezone
from pathlib import Path
import re
import shutil
import struct
import traceback
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / '.impeccable' / 'review'
BASE = os.environ.get('BANK_WEB_URL', 'http://localhost:8080')
API = os.environ.get('BANK_API_URL', 'http://localhost:3000/api')
BROWSER = os.environ.get('BANK_BROWSER', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe')
CAPTURES = []
MANIFEST = []
ASSETS = []
FAILURES = []
NETWORK_RESPONSES = []


def capture(page, filename):
    page.evaluate('document.fonts.ready')
    page.screenshot(path=str(OUT / filename), full_page=True)
    CAPTURES.append(filename)
    data = (OUT / filename).read_bytes()
    MANIFEST.append({'file': filename, 'url': page.url, 'viewport': page.viewport_size,
                     'capturedAt': datetime.now(timezone.utc).isoformat(),
                     'sha256': hashlib.sha256(data).hexdigest(),
                     'dimensions': list(struct.unpack('>II', data[16:24])),
                     'heading': page.locator('h1').all_text_contents(),
                     'assets': page.locator('script[type="module"][src], link[rel="stylesheet"][href]').evaluate_all(
                         '(els) => els.map(el => el.src || el.href)')})


def check_workflow(page, name, callback, results):
    """Keep independent evidence available while preserving a failing verdict."""
    try:
        callback()
    except Exception as error:
        FAILURES.append({'workflow': name, 'url': page.url, 'message': str(error),
                         'traceback': traceback.format_exc()})
        capture(page, 'failure-' + re.sub(r'[^a-z0-9]+', '-', name.lower()) + '.png')
        results.append({'interaction': name, 'status': 'fail', 'message': str(error)})


def monitor(page, errors, console_errors):
    page.on('pageerror', lambda error: errors.append({'url': page.url, 'message': str(error)}))
    page.on('console', lambda message: console_errors.append({'url': page.url, 'message': message.text})
            if message.type == 'error' else None)
    def record_dashboard(response):
        if response.url.endswith('/api/dashboard'):
            NETWORK_RESPONSES.append({'url': response.url, 'status': response.status,
                                      'recordedAt': datetime.now(timezone.utc).isoformat(),
                                      'body': response.json()})
    page.on('response', record_dashboard)


def dashboard_populated(page, results):
    recent = page.locator('section').filter(has=page.get_by_role('heading', name='Giao dịch gần đây', exact=True))
    expect(recent.get_by_text('Chưa tải được giao dịch gần đây.', exact=True)).to_have_count(0)
    expect(recent.locator('ul li a').first).to_be_visible()
    response = next(record for record in reversed(NETWORK_RESPONSES) if record['url'].endswith('/api/dashboard'))
    assert response['status'] == 200 and response['body']['degraded'] == [], response
    assert response['body']['recentTransactions'], 'Seeded customer dashboard must contain real recent transactions'
    results.append({'interaction': 'Seeded dashboard healthy API, no degraded parts and visible real recent transactions', 'status': 'pass'})


def sample_control(locator, label, results):
    """Measure selected important controls, not an exhaustive accessibility audit."""
    expect(locator).to_be_visible()
    sample = locator.evaluate('''el => {
      const s = getComputedStyle(el), box = el.getBoundingClientRect();
      const rgb = value => (value.match(/[\\d.]+/g) || []).map(Number);
      let bg = [255,255,255];
      for (const node of [el, ...function*(n) { while(n.parentElement) { n=n.parentElement; yield n; } }(el)].reverse()) {
        const c = rgb(getComputedStyle(node).backgroundColor), a = c[3] ?? 1;
        bg = bg.map((v,i) => (c[i] ?? v)*a + v*(1-a));
      }
      const fg = rgb(s.color), alpha = fg[3] ?? 1;
      const color = bg.map((v,i) => fg[i]*alpha + v*(1-alpha));
      const luminance = c => c.map(v => { v/=255; return v<=.04045?v/12.92:((v+.055)/1.055)**2.4; })
        .reduce((v,c,i) => v+c*[.2126,.7152,.0722][i],0);
      const a=luminance(color), b=luminance(bg);
      return {width:box.width,height:box.height,contrast:(Math.max(a,b)+.05)/(Math.min(a,b)+.05),
        foreground:s.color,background:bg,fontSize:s.fontSize,backgroundImage:s.backgroundImage};
    }''')
    results.append({'control': label, **sample})
    assert sample['width'] >= 43.5 and sample['height'] >= 43.5, (label, 'Target below 44px', sample)
    assert sample['contrast'] >= 4.5, (label, 'Text contrast below 4.5:1', sample)


def assert_dialog_focus(page, dialog):
    expect(dialog).to_be_visible()
    assert dialog.evaluate('(el) => el.tagName === "DIALOG" && el.matches(":modal")'), 'Expected native modal'
    controls = dialog.locator('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex="0"]')
    controls.last.focus()
    page.keyboard.press('Tab')
    # Edge visits browser chrome at the boundary (activeElement becomes BODY).
    # The next Tab must return to the modal, never an interactive background element.
    if page.evaluate('document.activeElement === document.body'):
        page.keyboard.press('Tab')
    assert dialog.evaluate('(el) => el.contains(document.activeElement)'), 'Tab escaped modal'
    controls.first.focus()
    page.keyboard.press('Shift+Tab')
    if page.evaluate('document.activeElement === document.body'):
        page.keyboard.press('Shift+Tab')
    assert dialog.evaluate('(el) => el.contains(document.activeElement)'), 'Shift+Tab escaped modal'


def mobile_navigation(page, role, results):
    page.set_viewport_size({'width': 390, 'height': 844})
    opener = page.get_by_role('navigation', name='Điều hướng nhanh').get_by_role('button', name='Tất cả', exact=True)
    opener.click()
    dialog = page.get_by_role('dialog', name='Điều hướng MiniBank')
    assert_dialog_focus(page, dialog)
    sample_control(dialog.get_by_role('button', name='Đóng', exact=True), role + ' mobile menu close', results)
    links = dialog.get_by_role('navigation', name='Tất cả chức năng').get_by_role('link')
    destinations = links.evaluate_all('(links) => links.map(a => ({href:a.getAttribute("href"),label:a.textContent.trim()}))')
    assert len(destinations) == (8 if role == 'customer' else 5), destinations
    capture(page, role + '-navigation-mobile.png')
    page.keyboard.press('Escape')
    expect(dialog).not_to_be_visible()
    expect(opener).to_be_focused()
    sample_control(opener, role + ' mobile all navigation', results)
    opener.click()
    dialog.get_by_role('button', name='Đóng', exact=True).click()
    expect(dialog).not_to_be_visible()
    expect(opener).to_be_focused()
    for destination in destinations:
        opener.click()
        dialog.get_by_role('link', name=destination['label'], exact=True).click()
        expect(page).to_have_url(BASE + destination['href'])
        expect(dialog).not_to_be_visible()
        expect(page.locator('h1')).to_be_visible()
    results.append({'interaction': role + ' mobile navigation, all destinations, focus trap and Escape', 'status': 'pass'})


def customer_interactions(page, accounts, results):
    page.set_viewport_size({'width': 1440, 'height': 900})
    page.goto(BASE + '/', wait_until='networkidle')
    section = page.get_by_role('region', name='Tài khoản của tôi')
    section.get_by_role('button', name='Ẩn số tiền', exact=True).click()
    expect(section.get_by_role('button', name='Hiện số tiền', exact=True)).to_have_attribute('aria-pressed', 'true')
    expect(section.get_by_text('••••••', exact=True).first).to_be_visible()
    section.get_by_role('button', name='Hiện số tiền', exact=True).click()
    expect(section.get_by_text('••••••', exact=True)).to_have_count(0)
    results.append({'interaction': 'Account balance privacy hides and restores amounts', 'status': 'pass'})
    copy = section.get_by_role('button', name=re.compile('^Sao chép số tài khoản'))
    copy.click()
    number = section.get_by_label('Tài khoản thanh toán').locator('option:checked').inner_text()
    assert page.evaluate('navigator.clipboard.readText()') == number
    expect(page.get_by_role('status').filter(has_text='Đã sao chép số tài khoản')).to_be_visible()
    sample_control(copy, 'Dashboard account copy', results)
    results.append({'interaction': 'Account number copied to browser clipboard', 'status': 'pass'})

    page.goto(BASE + '/transfer', wait_until='networkidle')
    source = next(a for a in accounts if a['status'] == 'ACTIVE')
    page.get_by_label('Từ tài khoản', exact=False).select_option(source['id'])
    page.get_by_label('Số tài khoản nhận', exact=True).fill('1000000002')
    page.get_by_label('Số tiền', exact=True).fill('10000')
    page.get_by_label('Nội dung', exact=True).fill('Kiểm tra giao diện — không thực hiện')
    review = page.get_by_role('button', name='Kiểm tra chuyển tiền', exact=True)
    expect(review).to_be_enabled()
    sample_control(review, 'Transfer review action', results)
    review.click()
    dialog = page.get_by_role('dialog', name='Xác nhận chuyển tiền')
    assert_dialog_focus(page, dialog)
    expect(dialog.get_by_text(re.compile(re.escape(source['accountNumber'])))).to_be_visible()
    expect(dialog.get_by_text(re.compile('1000000002'))).to_be_visible()
    expect(dialog.get_by_text(re.compile(r'10[.,]000'))).to_be_visible()
    capture(page, 'customer-transfer-confirm-desktop.png')
    page.set_viewport_size({'width': 390, 'height': 844})
    capture(page, 'customer-transfer-confirm-mobile.png')
    dialog.get_by_role('button', name='Quay lại', exact=True).click()
    expect(dialog).not_to_be_visible()
    expect(page.get_by_label('Số tài khoản nhận', exact=True)).to_have_value('1000000002')
    results.append({'interaction': 'Transfer source, destination and amount reviewed then cancelled', 'status': 'pass'})

    page.set_viewport_size({'width': 1440, 'height': 900})
    page.goto(BASE + '/bills', wait_until='networkidle')
    page.get_by_label(re.compile('Mã khách hàng')).fill('PE0100123')
    lookup = page.get_by_role('button', name='Tra cứu', exact=True)
    sample_control(lookup, 'Bill lookup action', results)
    lookup.click()
    bill = page.locator('li').filter(has=page.get_by_text('EVN2611001', exact=True))
    expect(bill).to_be_visible()
    capture(page, 'customer-bills-lookup-desktop.png')
    bill.get_by_role('button', name='Thanh toán', exact=True).click()
    dialog = page.get_by_role('dialog', name='Xác nhận thanh toán', exact=True)
    assert_dialog_focus(page, dialog)
    for value in [source['accountNumber'], 'PE0100123', 'EVN2611001']:
        expect(dialog.get_by_text(re.compile(re.escape(value)))).to_be_visible()
    amount = bill.locator('.tabular-nums').inner_text()
    expect(dialog.get_by_text(amount, exact=True)).to_be_visible()
    capture(page, 'customer-bills-confirm-desktop.png')
    page.set_viewport_size({'width': 390, 'height': 844})
    capture(page, 'customer-bills-confirm-mobile.png')
    dialog.get_by_role('button', name='Quay lại', exact=True).click()
    expect(dialog).not_to_be_visible()
    expect(bill.get_by_role('button', name='Thanh toán', exact=True)).to_be_enabled()
    results.append({'interaction': 'EVN bill details and amount reviewed then cancelled', 'status': 'pass'})

    page.set_viewport_size({'width': 1440, 'height': 900})
    page.goto(BASE + '/reports', wait_until='networkidle')
    chart = page.get_by_role('figure', name='Biểu đồ thu chi theo ngày')
    expect(chart.get_by_role('img')).to_be_visible()
    table = chart.get_by_role('table', name='Các ngày có giao dịch')
    expect(table).to_be_visible()
    assert table.locator('tbody tr').count() > 0, 'Expected real populated report dates'
    results.append({'interaction': 'Reports expose a named chart and populated accessible daily table', 'status': 'pass'})
    start = page.get_by_label('Từ ngày', exact=True)
    end = page.get_by_label('Đến ngày', exact=True)
    original_start, original_end = start.input_value(), end.input_value()
    start.fill('2025-01-01')
    end.fill('2026-11-01')
    expect(page.get_by_role('alert').filter(has_text='366')).to_be_visible()
    expect(page.get_by_role('button', name='Tải báo cáo', exact=True)).to_be_disabled()
    start.fill('2026-11-20')
    end.fill('2026-11-01')
    expect(page.get_by_role('alert').filter(has_text='Ngày kết thúc')).to_be_visible()
    expect(page.get_by_role('button', name='Tải báo cáo', exact=True)).to_be_disabled()
    start.fill(original_start)
    end.fill(original_end)
    results.append({'interaction': 'Report range rejects reversed dates and more than 366 days', 'status': 'pass'})
    sample_control(page.get_by_role('button', name='Tải báo cáo', exact=True), 'Report download action', results)
    for extension in ['CSV', 'PDF']:
        page.get_by_label(re.compile('^Định dạng')).select_option(extension.lower())
        with page.expect_download() as download:
            page.get_by_role('button', name='Tải báo cáo', exact=True).click()
        data = Path(download.value.path()).read_bytes()
        assert data.startswith(b'\xef\xbb\xbf' if extension == 'CSV' else b'%PDF-'), extension + ' invalid download'
        assert download.value.suggested_filename.lower().endswith('.' + extension.lower())
        results.append({'download': extension, 'bytes': len(data), 'status': 'pass'})


def beneficiary_interactions(page, results):
    page.set_viewport_size({'width': 390, 'height': 844})
    page.goto(BASE + '/beneficiaries', wait_until='networkidle')
    page.get_by_role('button', name='Thêm người nhận', exact=True).click()
    form = page.get_by_role('region', name='Thêm người nhận', exact=True)
    expect(form).to_be_visible()
    expect(form.get_by_role('button', name='Lưu người nhận')).to_be_disabled()
    form.get_by_label('Số tài khoản', exact=True).fill('1000000002')
    expect(form.get_by_label('Tên gợi nhớ')).not_to_have_value('')
    form.get_by_label('Tên gợi nhớ').fill('QA chỉ kiểm tra, không lưu')
    expect(form.get_by_role('button', name='Lưu người nhận')).to_be_enabled()
    capture(page, 'customer-beneficiary-add-mobile.png')
    form.get_by_role('button', name='Hủy', exact=True).click()
    expect(form).not_to_be_visible()
    delete = page.get_by_role('button', name='Xóa', exact=True).first
    if delete.count():
        delete.click()
        dialog = page.get_by_role('dialog')
        assert_dialog_focus(page, dialog)
        capture(page, 'customer-beneficiary-delete-mobile.png')
        page.keyboard.press('Escape')
        expect(dialog).not_to_be_visible()
        expect(delete).to_be_focused()
    else:
        results.append({'limitation': 'No existing beneficiary: delete confirmation not exercised; no fixture created'})
    results.append({'interaction': 'Beneficiary account lookup, valid add cancellation and available native delete dialog', 'status': 'pass'})


def beneficiary_native_dialog(page, transaction_id, results):
    page.set_viewport_size({'width': 390, 'height': 844})
    page.goto(BASE + '/transactions/' + transaction_id + '/result', wait_until='networkidle')
    opener = page.get_by_role('button', name='Lưu người nhận', exact=True)
    opener.click()
    dialog = page.get_by_role('dialog', name='Thêm người nhận', exact=True)
    assert_dialog_focus(page, dialog)
    expect(dialog.get_by_label('Số tài khoản', exact=True)).not_to_have_value('')
    expect(dialog.get_by_role('button', name='Lưu người nhận', exact=True)).to_be_enabled()
    capture(page, 'fixture-beneficiary-dialog-mobile.png')
    page.keyboard.press('Escape')
    expect(dialog).not_to_be_visible()
    expect(opener).to_be_focused()
    opener.click()
    dialog.get_by_role('button', name='Hủy', exact=True).click()
    expect(dialog).not_to_be_visible()
    expect(opener).to_be_focused()
    results.append({'interaction': 'Completed real transfer opens prefilled native beneficiary modal; focus trap, Escape and cancel restore focus', 'status': 'pass'})


def staff_interactions(page, account, identity, results):
    page.set_viewport_size({'width': 390, 'height': 844})
    page.goto(BASE + '/staff/customers', wait_until='networkidle')
    search = page.get_by_role('textbox', name='Tìm khách hàng hoặc tài khoản')
    search.fill(identity['email'])
    page.get_by_role('button', name='Tìm kiếm', exact=True).click()
    row = page.locator('main ul li').filter(has_text=identity['email'])
    expect(row).to_have_count(1)
    expect(row.get_by_role('link', name=identity['fullName'], exact=True)).to_be_visible()
    expect(row.get_by_text('Đang hoạt động', exact=True)).to_be_visible()
    open_profile = row.get_by_role('link', name='Mở hồ sơ', exact=True)
    sample_control(open_profile, 'Staff mobile open customer profile', results)
    open_profile.click()
    expect(page.locator('h1')).to_have_text(identity['fullName'])
    expect(page.locator('main').get_by_text(identity['email'], exact=True)).to_be_visible()
    # Mobile account cards expose native links; exercise their keyboard access.
    account_link = page.get_by_role('link', name='Mở tài khoản ' + account['accountNumber'], exact=True)
    expect(account_link).to_be_visible()
    account_link.focus()
    expect(account_link).to_be_focused()
    page.keyboard.press('Enter')
    expect(page).to_have_url(BASE + '/staff/accounts/' + account['id'])
    for kind in ['Nộp tiền', 'Rút tiền']:
        page.get_by_role('group', name='Loại giao dịch').get_by_role('button', name=kind, exact=True).click()
        page.get_by_label('Số tiền', exact=True).fill('10000')
        page.get_by_label('Ghi chú', exact=True).fill('QA — chỉ kiểm tra xác nhận')
        # aria-pressed selects operation; type=submit opens its native confirmation.
        submit = page.locator('form button[type="submit"]').filter(has_text=kind)
        expect(submit).to_be_enabled()
        submit.click()
        dialog = page.get_by_role('dialog', name='Xác nhận ' + kind.lower(), exact=True)
        assert_dialog_focus(page, dialog)
        expect(dialog.get_by_text(re.compile(re.escape(account['accountNumber'])))).to_be_visible()
        expect(dialog.get_by_text(re.compile(re.escape(identity['fullName'])))).to_be_visible()
        expect(dialog.get_by_text(re.compile(r'10[.,]000'))).to_be_visible()
        page.keyboard.press('Escape')
        expect(dialog).not_to_be_visible()
        expect(submit).to_be_focused()
    page.get_by_role('group', name='Loại giao dịch').get_by_role('button', name='Rút tiền', exact=True).click()
    page.get_by_label('Số tiền', exact=True).fill(str(account['availableBalance'] + 1))
    expect(page.get_by_text('Vượt số dư khả dụng', exact=True)).to_be_visible()
    expect(page.locator('form button[type="submit"]')).to_be_disabled()
    results.append({'interaction': 'Staff mobile search and identity, keyboard account access, deposit/withdraw confirmations cancelled, overdraft prevented', 'status': 'pass'})


def main():
    run_at = datetime.now(timezone.utc).isoformat()
    CAPTURES.clear()
    MANIFEST.clear()
    ASSETS.clear()
    FAILURES.clear()
    NETWORK_RESPONSES.clear()
    OUT.mkdir(parents=True, exist_ok=True)
    report_file = OUT / ('browser-diagnostic.json' if os.environ.get('BANK_DIAGNOSTIC') == '1' else 'browser-check.json')
    report_file.write_text(json.dumps({'runAt': run_at, 'status': 'RUNNING', 'captures': []}), encoding='utf-8')
    fixture_email = os.environ.get('BANK_FIXTURE_EMAIL')
    if not fixture_email:
        raise RuntimeError('Set BANK_FIXTURE_EMAIL=verify-<fixture run>-0@example.test after running scripts/verify.py; receipt checks require an account with a completed transfer.')
    results = []
    errors = []
    console_errors = []
    blocked_operations = []
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=BROWSER, headless=True)
        browser_version = browser.version
        public = browser.new_context(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce', locale='vi-VN')
        page = public.new_page()
        monitor(page, errors, console_errors)
        page.goto(BASE + '/login', wait_until='networkidle')
        asset_url = page.locator('script[type="module"][src]').evaluate('(el) => el.src')
        asset_hash = hashlib.sha256(public.request.get(asset_url).body()).hexdigest()
        for url in page.locator('script[type="module"][src], link[rel="stylesheet"][href]').evaluate_all('(els) => els.map(el => el.src || el.href)'):
            data = public.request.get(url)
            assert data.ok, ('Asset failed', url, data.status)
            ASSETS.append({'url': url, 'sha256': hashlib.sha256(data.body()).hexdigest(), 'bytes': len(data.body())})
        expected_asset = os.environ.get('BANK_EXPECTED_ASSET')
        expected_css = os.environ.get('BANK_EXPECTED_CSS')
        if expected_asset:
            assert asset_url.rsplit('/', 1)[-1] == expected_asset, ('Unexpected deployment', asset_url)
        if expected_css:
            assert any(a['url'].rsplit('/', 1)[-1] == expected_css for a in ASSETS), ASSETS
        for route in ['/login', '/register']:
            page.goto(BASE + route, wait_until='networkidle')
            capture(page, route[1:] + '-desktop.png')
            assert page.locator('h1').count() == 1, route
            page.set_viewport_size({'width': 390, 'height': 844})
            capture(page, route[1:] + '-mobile.png')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), route + ' mobile overflow'
            page.set_viewport_size({'width': 1440, 'height': 900})
        page.goto(BASE + '/login', wait_until='networkidle')
        page.locator('button[type="submit"]').click()
        assert page.locator('input[aria-invalid="true"]').count() >= 1, 'Login form has no accessible validation'
        sample_control(page.locator('button[type="submit"]'), 'Login submit action', results)
        public.close()

        for role, email, password, routes in [
            ('customer', 'an@minibank.local', 'Customer@123',
             ['/', '/accounts', '/transfer', '/bills', '/beneficiaries', '/transactions', '/reports', '/profile']),
            ('staff', 'staff@minibank.local', 'Staff@123',
             ['/staff/customers', '/staff/counter', '/staff/transactions', '/staff/reports', '/staff/profile']),
            ('fixture', fixture_email,
             os.environ.get('BANK_FIXTURE_PASSWORD', 'Acceptance@123'), []),
        ]:
            context = browser.new_context(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce', locale='vi-VN', permissions=['clipboard-read', 'clipboard-write'])
            page = context.new_page()
            monitor(page, errors, console_errors)
            def prevent_money_movement(route):
                if route.request.method not in ['GET', 'HEAD', 'OPTIONS'] and '/api/auth/' not in route.request.url:
                    blocked_operations.append(route.request.url)
                    route.abort()
                else:
                    route.continue_()
            context.route('**/api/**', prevent_money_movement)
            page.goto(BASE + '/login', wait_until='networkidle')
            page.locator('input[type="email"]').fill(email)
            page.locator('input[type="password"]').fill(password)
            with page.expect_response(lambda r: r.url.endswith('/api/auth/login') and r.request.method == 'POST') as response:
                page.locator('button[type="submit"]').click()
            pair = response.value.json()
            assert response.value.status == 200, ('Login failed', pair)
            page.wait_for_url(lambda url: '/login' not in str(url))
            auth = {'Authorization': 'Bearer ' + pair['accessToken']}
            if role == 'customer':
                accounts = context.request.get(API + '/accounts', headers=auth).json()
                routes = [*routes, '/accounts/' + accounts[0]['id']]
            elif role == 'staff':
                accounts = context.request.get(API + '/accounts?number=1000000001', headers=auth).json()
                routes = [*routes, '/staff/accounts/' + accounts[0]['id'],
                          '/staff/customers/' + accounts[0]['ownerId']]
                transactions = context.request.get(API + '/transactions?status=COMPLETED&pageSize=1', headers=auth).json()
                assert transactions['items'], 'Need completed fixture transaction for staff detail evidence'
                routes.append('/staff/transactions/' + transactions['items'][0]['id'])
                identity = context.request.get(API + '/users/' + accounts[0]['ownerId'], headers=auth).json()
            else:
                transactions = context.request.get(API + '/transactions?status=COMPLETED&kind=TRANSFER&pageSize=1', headers=auth).json()
                assert transactions['items'], 'Need completed fixture transaction for receipt evidence'
                transaction_id = transactions['items'][0]['id']
                routes = ['/transactions/' + transaction_id + suffix for suffix in ['', '/result', '/receipt']]

            for route in routes:
                slug = role + ('-dashboard' if route == '/' else route.replace('/', '-'))
                page.set_viewport_size({'width': 1440, 'height': 900})
                page.goto(BASE + route, wait_until='networkidle')
                if role == 'customer' and route == '/':
                    check_workflow(page, 'populated customer dashboard', lambda: dashboard_populated(page, results), results)
                assert page.locator('h1').count() == 1, (route, 'Expected one page title')
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), route + ' desktop overflow'
                capture(page, slug + '-desktop.png')
                for width in [1280, 390, 320]:
                    page.set_viewport_size({'width': width, 'height': 844 if width < 768 else 900})
                    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (route, width, 'horizontal overflow')
                    if width == 390:
                        capture(page, slug + '-mobile.png')
                results.append({'route': route, 'viewports': [1440, 1280, 390, 320], 'status': 'pass'})

            if role != 'fixture':
                check_workflow(page, role + ' mobile navigation', lambda: mobile_navigation(page, role, results), results)
            if role == 'customer':
                check_workflow(page, 'customer interactions', lambda: customer_interactions(page, accounts, results), results)
                check_workflow(page, 'beneficiary interactions', lambda: beneficiary_interactions(page, results), results)
            elif role == 'staff':
                check_workflow(page, 'staff mobile workflows', lambda: staff_interactions(page, accounts[0], identity, results), results)
            else:
                check_workflow(page, 'native beneficiary dialog', lambda: beneficiary_native_dialog(page, transaction_id, results), results)
            context.close()
        for asset in ASSETS:
            assert hashlib.sha256(browser.new_context().request.get(asset['url']).body()).hexdigest() == asset['sha256'], 'Deployment changed during QA'
        browser.close()
    for original, alias in [('customer-dashboard-desktop.png', 'desktop.png'), ('customer-dashboard-mobile.png', 'mobile.png')]:
        shutil.copyfile(OUT / original, OUT / alias)
    status = 'PASS' if not (errors or console_errors or blocked_operations or FAILURES) else 'FAIL'
    report_file.write_text(json.dumps({'runAt': run_at, 'completedAt': datetime.now(timezone.utc).isoformat(),
        'browser': {'executable': BROWSER, 'version': browser_version, 'headless': True, 'locale': 'vi-VN', 'reducedMotion': 'reduce'},
        'status': status, 'deployedAsset': {'url': asset_url, 'sha256': asset_hash}, 'assets': ASSETS, 'captures': CAPTURES,
        'manifest': MANIFEST, 'failures': FAILURES, 'dashboardAliases': {'desktop.png': 'customer-dashboard-desktop.png', 'mobile.png': 'customer-dashboard-mobile.png'},
        'checks': results, 'pageErrors': errors, 'consoleErrors': console_errors,
        'dashboardNetworkResponses': NETWORK_RESPONSES,
        'blockedBankingOperations': blocked_operations}, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps({'status': status, 'routes': len([r for r in results if 'route' in r]), 'captures': len(CAPTURES), 'failures': FAILURES, 'pageErrors': errors,
        'consoleErrors': console_errors, 'evidence': str(OUT)}, indent=2))
    assert status == 'PASS', 'Browser QA failed; see browser-check.json'


if __name__ == '__main__':
    try:
        main()
    except Exception:
        report = OUT / ('browser-diagnostic.json' if os.environ.get('BANK_DIAGNOSTIC') == '1' else 'browser-check.json')
        if report.exists() and json.loads(report.read_text(encoding='utf-8')).get('status') == 'RUNNING':
            report.write_text(json.dumps({'status': 'FAIL', 'completedAt': datetime.now(timezone.utc).isoformat(),
                'fatalError': traceback.format_exc(), 'assets': ASSETS, 'captures': CAPTURES, 'manifest': MANIFEST}, ensure_ascii=False, indent=2), encoding='utf-8')
        raise

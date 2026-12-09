"""Build the Vietnamese MiniBank SOA defense deck. Requires python-pptx and Pillow."""
from pathlib import Path
from io import BytesIO
from zipfile import ZipFile
from collections import Counter
from hashlib import sha256
import os
from PIL import Image, ImageFont
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE, MSO_SHAPE_TYPE
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR, MSO_AUTO_SIZE

ROOT = Path(r'D:\Workspace\Nam5\KTHDV-Project-Banking\mini-banking-system')
REPORT = ROOT / 'docs/report'
DIAG, UI = REPORT / 'diagrams', REPORT / 'assets/ui'
OUTPUT = REPORT / 'SOA-MiniBank-Slide.pptx'
deck = Presentation()
W, H = 13+1/3, 7.5
I = Inches
deck.slide_width, deck.slide_height = I(W), I(H)
NAVY, BLUE, GREEN, RED, AMBER = '0F2942','3048D9','1D6A49','AC342F','865B12'
BODY, MUTED, EDGE, PALE, WHITE, SOFT = '334155','64748B','E2E8F0','EEF2FF','FFFFFF','F8FAFC'
FONT = 'Segoe UI'
font_dir = Path(os.environ['WINDIR']) / 'Fonts'
font_paths = [font_dir/'segoeui.ttf',font_dir/'segoeuib.ttf']
for folder in [font_dir, Path(os.environ['LOCALAPPDATA'])/'Microsoft/Windows/Fonts']:
    regular = list(folder.glob('BeVietnamPro-Regular.ttf'))
    bold = list(folder.glob('BeVietnamPro-Bold.ttf'))
    if regular and bold:
        FONT, font_paths = 'Be Vietnam Pro', [regular[0],bold[0]]
        break
expected_images = []
def rgb(s): return RGBColor.from_string(s)
def box(s,x,y,w,h,fill,stroke=None):
    q=s.shapes.add_shape(MSO_SHAPE.RECTANGLE,I(x),I(y),I(w),I(h))
    q.shadow.inherit=False
    q.fill.solid()
    q.fill.fore_color.rgb=rgb(fill)
    q.line.fill.background()
    if stroke:
        q.line.color.rgb=rgb(stroke)
        q.line.width=Pt(.65)
    return q

def text(s,x,y,w,h,value,size=16,color=BODY,bold=False,align=PP_ALIGN.LEFT,anchor=MSO_ANCHOR.MIDDLE,fixed=False):
    # Measure at 4x point resolution. Reserve 4% horizontally and 15% vertically.
    while size >= 8:
        ft=ImageFont.truetype(str(font_paths[int(bold)]),round(size*4))
        lines=[]
        for paragraph in value.split('\n'):
            line=''
            for word in paragraph.split():
                trial=(line+' '+word).strip()
                if line and ft.getlength(trial)>w*72*4*.96:
                    lines.append(line)
                    line=word
                else: line=trial
            lines.append(line)
        leading=size*1.31
        if leading*len(lines)<=h*72*.85 and max(ft.getlength(a) for a in lines)<=w*72*4*.96:
            break
        if fixed:
            raise ValueError(f'{size} pt text exceeds {w:.2f} × {h:.2f} in: {value}')
        size-=.5
    else: raise ValueError(value)
    q=s.shapes.add_textbox(I(x),I(y),I(w),I(h))
    f=q.text_frame
    f.word_wrap=True
    f.auto_size=MSO_AUTO_SIZE.NONE
    f.vertical_anchor=anchor
    f.margin_top=f.margin_bottom=f.margin_left=f.margin_right=0
    p=f.paragraphs[0]
    p.text='\v'.join(lines)
    p.alignment=align
    p.line_spacing=Pt(leading)
    p.space_before=p.space_after=Pt(0)
    p.font.name=FONT
    p.font.size=Pt(size)
    p.font.bold=bold
    p.font.color.rgb=rgb(color)
    return q

def picture(s,path,x,y,w,h,region=None):
    with Image.open(path) as im:
        iw,ih=im.size
        src=str(path)
        if region:
            assert 0 <= region[0] < region[2] <= iw and 0 <= region[1] < region[3] <= ih
            detail=im.crop(region)
            iw,ih=detail.size
            src=BytesIO()
            detail.save(src,format='PNG')
            src.seek(0)
    scale=min(w/iw,h/ih)
    pw,ph=iw*scale,ih*scale
    q=s.shapes.add_picture(src,I(x+(w-pw)/2),I(y+(h-ph)/2),I(pw),I(ph))
    q.name=path.name+(' · chi tiết' if region else '')
    expected_images.append((len(deck.slides),q.name,sha256(q.image.blob).digest()))
    return q

def base(title=None,section=None,preserve_case=False,compact=False):
    s=deck.slides.add_slide(deck.slide_layouts[6])
    s.background.fill.solid()
    s.background.fill.fore_color.rgb=rgb(WHITE)
    if title:
        text(s,.58,.18 if compact else .45,12.1,.26,section if preserve_case else section.upper(),11,BLUE,True)
        text(s,.55,.43 if compact else .75,12.25,.69,title,30,NAVY,True)
        box(s,.55,7.05,12.23,.012,EDGE)
        text(s,.56,7.1,10,.24,'MiniBank · Kiến Trúc Hướng Dịch Vụ (SOA) · Nhóm 23Nh11',9,MUTED)
        text(s,11.66,7.1,1.12,.24,f'{len(deck.slides)} / 17',9,BLUE,True,PP_ALIGN.RIGHT)
    return s

def notes(s,value):
    s.notes_slide.notes_text_frame.text=value

def panel(s,x,y,w,h,items,color=BLUE,tint=SOFT,fixed=False):
    box(s,x,y,w,h,tint)
    cell=(h-.34)/len(items)
    for j,(a,b) in enumerate(items):
        top=y+.17+j*cell
        if j: box(s,x+.19,top,w-.38,.012,EDGE)
        text(s,x+.22,top+.045,w-.44,.37,a,15,color,True,anchor=MSO_ANCHOR.TOP,fixed=fixed)
        text(s,x+.22,top+.41,w-.44,cell-.47,b,15 if fixed else 16,BODY,anchor=MSO_ANCHOR.TOP,fixed=fixed)

def fig(title,tag,asset,items,color=BLUE,tint=SOFT,width=8.55,fixed=False):
    s=base(title,tag)
    picture(s,DIAG/(asset+'.png'),.55,1.52,width,5.33)
    x=.55+width+.22
    panel(s,x,1.57,12.78-x,5.15,items,color,tint,fixed)
    return s

team=[
('Nguyễn Thanh Hiếu','102230239','API Gateway, Docker Compose và thiết kế kiến trúc'),
('Nguyễn Tạ Đình Việt','102230277','Transaction Service, điều phối Saga và phục hồi giao dịch'),
('Nguyễn Mạnh Kiên','102230248','Account Service, khóa dòng, giữ tiền và sao kê'),
('Nguyễn Văn Tiến','102230271','Payment Service, Report Service và xử lý sự kiện'),
('Lương Công Khánh','102230246','Identity Service và giao diện khách hàng, nhân viên')]
s=base()
box(s,0,0,.18,7.5,NAVY)
for j in range(8):
    box(s,10.25+j*.35,.62,.009,3.15,EDGE)
for j in range(10):
    box(s,10.25,.62+j*.35,2.46,.009,EDGE)
for x,y in [(10.6,3.42),(11.3,2.72),(12,2.02),(12.7,1.32)]:
    box(s,x-.055,y-.055,.11,.11,BLUE)
text(s,.7,.55,12,.38,'ĐẠI HỌC BÁCH KHOA — ĐẠI HỌC ĐÀ NẴNG · KHOA CÔNG NGHỆ THÔNG TIN',13,BLUE,True)
text(s,.67,1.17,9.5,2.04,'Hệ thống Ngân hàng và\nThanh toán Phân tán — MiniBank',40,NAVY,True)
text(s,.72,3.30,11.8,.92,'Môn học: Kiến Trúc Hướng Dịch Vụ (SOA) · Lớp 23Nh11\nHướng 1: Giao dịch phân tán, đồng thời & cô lập lỗi',18,BODY)
text(s,.72,4.32,10,.46,'GVHD: Đồng Ngọc Nguyên Thịnh',18,NAVY,True)
box(s,.72,5.31,11.93,.013,EDGE)
for j,(name,student,_) in enumerate(team):
    x=.72+j*2.42
    text(s,x,5.55,2.36,.41,name,14,NAVY,True)
    text(s,x,5.94,2.33,.36,student,12,MUTED)
text(s,.72,6.66,9,.34,'Đà Nẵng, 12/2026',13,MUTED)
s=base('Bài toán & mục tiêu chất lượng SOA','Mục tiêu thiết kế')
pillars=[('Nhất quán dữ liệu tiền',['Bảo toàn tổng tiền sau giao dịch.','Xử lý đúng 20 lệnh song song.','Chống ghi trùng bằng Idempotency 4 tầng.']),('Giao dịch phân tán\nvà cô lập lỗi',['Điều phối Saga qua Hold, Capture và Release.','Circuit Breaker cô lập dịch vụ lỗi.','RabbitMQ cấp dữ liệu cho mô hình đọc.']),('Triển khai và truy vết\nxuyên dịch vụ',['Khởi chạy 9 container bằng Docker Compose.','Theo dấu từng yêu cầu qua X-Request-Id.','Giám sát dịch vụ và chuỗi Saga tại quầy.'])]
for j,(a,bs) in enumerate(pillars):
    x=.55+j*4.14
    box(s,x,1.85,3.95,3.85,SOFT)
    box(s,x,1.85,3.95,.055,[BLUE,NAVY,GREEN][j])
    text(s,x+.23,2.07,3.49,.92,a,20,NAVY,True,anchor=MSO_ANCHOR.TOP,fixed=True)
    for k,b in enumerate(bs):
        box(s,x+.22,3.30+k*.80,.065,.065,BLUE)
        text(s,x+.41,3.20+k*.80,3.33,.70,b,15,anchor=MSO_ANCHOR.TOP,fixed=True)
box(s,.55,6.08,12.23,.62,PALE)
text(s,.70,6.12,11.93,.53,'5 dịch vụ lõi   ·   5 CSDL PostgreSQL độc lập   ·   1 API Gateway   ·   1 RabbitMQ Broker   ·   14/14 NFR đạt',16,BLUE,True,PP_ALIGN.CENTER)
fig('Kiến trúc tổng thể hệ thống','Kiến trúc hệ thống  /  C4 Container','02-c4-container',[
('Điểm vào','Web SPA (:8080) gửi yêu cầu tới API Gateway (:3000).'),
('Năm dịch vụ nghiệp vụ','Identity, Account, Transaction, Payment và Report dùng cổng 3001–3005.'),
('Hai kênh giao tiếp','HTTP/REST xử lý đồng bộ. AMQP phân phối sự kiện qua minibank.events.')],width=8.8)
s=base('Database-per-Service với 5 CSDL độc lập','Kiến trúc dữ liệu',compact=True)
picture(s,DIAG/'04-db-per-service-erd.png',.55,1.13,9.30,5.84,(35,35,3005,1885))
panel(s,10.08,1.38,2.70,5.34,[
('Quyền sở hữu','Mỗi dịch vụ có CSDL và tài khoản PostgreSQL riêng.'),
('Ranh giới dữ liệu','Không có khóa ngoại giữa các CSDL.'),
('Số dư và tiền tệ','Chỉ Account sửa số dư. Số tiền lưu bằng bigint (VND).')])
s=base('API Gateway bảo vệ và tổng hợp dữ liệu','Điểm vào hệ thống')
picture(s,DIAG/'03a-c3-gateway.png',.55,1.68,9.08,4.08)
box(s,.55,5.90,9.08,.82,PALE)
text(s,.77,6.02,8.64,.56,'RequestId → JwtAuthGuard → ThrottlerGuard → Proxy / Dashboard',16,BLUE,True)
panel(s,9.86,1.67,2.92,5.05,[
('Xác thực','Kiểm tra JWT HS256 và làm sạch header X-User-*.'),
('Tuyến nội bộ','Gateway trả 404 cho /internal/*.'),
('Circuit Breaker','Mở sau 5 lỗi 5xx. Thăm dò sau 10 giây.'),
('GET /api/dashboard','Promise.allSettled trả dữ liệu còn lại khi Report dừng.')])
fig('Chuyển tiền nội bộ và kiểm soát đồng thời','PostgreSQL  /  Account Service','05a-seq-transfer',[
('Ghi nợ và ghi có','Ghi cả hai bút toán trong một transaction tại account_db.'),
('Khóa theo thứ tự','FOR UPDATE khóa theo id tăng dần để tránh deadlock.'),
('Bảo vệ số dư','UPDATE có điều kiện chỉ trừ tiền khi số dư đủ.'),
('Idempotency 4 tầng','SHA-256 phát hiện cùng khóa, khác nội dung và trả 409.')],width=8.30,fixed=True)
fig('Thanh toán hóa đơn bằng Saga','Saga Orchestration  /  Hold và Capture','05b-seq-saga-success',[
('Bước 1 · Reserve','Tạo Hold, giảm số dư khả dụng (available_balance).'),
('Bước 2 · Charge','Gọi Payment Service theo transactionId để thanh toán hóa đơn.'),
('Bước 3 · Capture','Trừ balance, ghi bút toán DEBIT rồi phát sự kiện transaction.completed.')],GREEN)
s=fig('FAIL001 · Hoàn tác khi thanh toán thất bại','Saga  /  Compensation','05c-seq-saga-rollback',[
('Hóa đơn 300.000 đ','PENDING → FUNDS_HELD\n→ COMPENSATING → FAILED'),
('Giải phóng khoản giữ','Hold chuyển sang RELEASED. Số dư khả dụng được khôi phục 100%.'),
('Sao kê','Không phát sinh bút toán ghi nợ hoặc hoàn tiền thừa.')],RED,'FDF5F4',8.43)
s=fig('SLOW001 · Phục hồi giao dịch quá hạn','Saga  /  RecoveryJob','05d-seq-timeout-recovery',[
('202 Accepted','Payment mất 10 giây (ngưỡng 5 giây). Giao dịch vẫn ở FUNDS_HELD.'),
('Phục hồi mỗi 30 giây','POST /ops/recovery/run\nX-Request-Id: recovery-<id>'),
('Một kết quả duy nhất','POST /internal/payments/:id/resolve\nKhóa transaction_id chặn chốt hai lần.')],AMBER,'FCF8EF',7.78,fixed=True)
notes(s,'Kích hoạt thủ công: POST /ops/recovery/run với X-Request-Id: recovery-<id>. RecoveryJob gọi POST /internal/payments/:id/resolve.')
s=base('Vòng đời trạng thái giao dịch và tài khoản','Quy tắc chuyển trạng thái')
picture(s,DIAG/'06-state-saga-account.png',.76,1.44,11.81,4.65)
for x,w,a,b in [(.55,6.65,'txn_status','6 trạng thái · WHERE status = $from bảo vệ mỗi lần chuyển.'),(7.36,5.42,'account_status','ACTIVE / FROZEN / CLOSED')]:
    box(s,x,6.16,w,.64,PALE)
    text(s,x+.12,6.18,w-.24,.25,a,11,BLUE,True)
    text(s,x+.12,6.43,w-.24,.29,b,13,NAVY)
fig('RabbitMQ cô lập lỗi báo cáo khỏi luồng giao dịch','Sự kiện  /  Mô hình đọc','05f-seq-report-isolation',[
('Định tuyến sự kiện','minibank.events định tuyến đến hàng đợi bền vững report.events.'),
('Khi Report dừng','Chuyển tiền và giao dịch tại quầy vẫn hoạt động.'),
('Nhận bù dưới 30 giây','ON CONFLICT (event_id) DO NOTHING loại sự kiện trùng.'),
('Sau khi commit','Consumer gửi ACK. SummaryJob đổi STALE → FRESH.')],width=8.3,fixed=True)
fig('Triển khai 9 container bằng Docker Compose','Hạ tầng triển khai','07-docker-deployment',[
('Khởi chạy','docker compose up -d --build'),
('Ba cổng ra host','8080, 3000, 15672. Dịch vụ lõi chỉ dùng mạng nội bộ.'),
('Tự khởi tạo','PostgreSQL nạp init.sql. RabbitMQ nạp definitions.json.'),
('Cấu hình demo','Hệ thống chạy trên máy có 8 GB RAM.')],width=8.4,fixed=True)

s=base('Dashboard khách hàng: dòng tiền và hạn mức ngày','Demo khách hàng  /  Tổng quan')
dashboard=UI/'02-customer-dashboard.png'
picture(s,dashboard,.55,1.52,4.65,5.29)
text(s,5.42,1.52,7.36,.46,'Dòng tiền 14 ngày và hạn mức chuyển tiền',19,NAVY,True)
picture(s,dashboard,5.42,2.02,7.36,3.36,(263,456,1391,968))
for j,(a,b) in enumerate([
    ('Tổng hợp','Gateway ghép dữ liệu qua /api/dashboard.'),
    ('Dòng tiền','Biểu đồ dùng dữ liệu /api/reports/cashflow.'),
    ('Hạn mức','Theo dõi phần đã dùng trong hạn mức 100.000.000 đ/ngày.'),
    ('Giao dịch','Khoản thanh toán đã hoàn tác hiển thị “Thất bại”.')]):
    top=5.40+j*.37
    box(s,5.42,top,7.36,.012,EDGE)
    text(s,5.45,top+.02,1.4,.34,a,14,BLUE,True)
    text(s,6.86,top+.02,5.91,.34,b,14)
s=base('Chuyển tiền theo lô & Biên lai điện tử','Demo khách hàng  /  Chuyển tiền theo lô & Biên lai điện tử')
for x,w,title,file,region,body in [
    (.55,7.10,'Chuyển cho 2–5 người nhận','03-customer-batch-transfer',(263,247,1398,687),'Mỗi lệnh chuyển có một Idempotency-Key riêng.'),
    (7.94,4.84,'Biên lai thanh toán hóa đơn','06-customer-receipt',(427,63,1011,882),'Sao chép mã giao dịch, X-Request-Id hoặc in biên lai khổ A4.')]:
    text(s,x,1.54,w,.55,title,21,NAVY,True)
    picture(s,UI/(file+'.png'),x,2.17,w,3.97,region)
    text(s,x,6.22,w,.57,body,15)
s=base('Giám sát dịch vụ, Circuit Breaker và chuỗi Saga','Demo nhân viên  /  Giám sát SOA',compact=True)
ops=UI/'09-staff-soa-ops.png'
# Include the recovery control at the natural boundary above the transaction list.
picture(s,ops,.55,1.14,6.47,4.51,(248,238,1407,1058))
box(s,7.24,1.20,5.54,4.26,SOFT)
for j,(label,body) in enumerate([
    ('Ma trận dịch vụ','Định danh 11 ms · Tài khoản 10 ms · Giao dịch 15 ms · Thanh toán 10 ms · Báo cáo 9 ms. Cả 5 bộ ngắt mạch đều đóng.'),
    ('Hàng đợi report.events','0 tin chờ, 0 tin chưa xác nhận. Một tiến trình đang nhận tin.'),
    ('Phục hồi giao dịch','“Chạy phục hồi ngay” kích hoạt RecoveryJob.')]):
    y=1.33+j*1.37
    if j: box(s,7.47,y-.08,5.08,.012,EDGE)
    text(s,7.49,y,5.02,.37,label,16,BLUE,True,anchor=MSO_ANCHOR.TOP)
    text(s,7.49,y+.38,5.02,.99,body,15,anchor=MSO_ANCHOR.TOP,fixed=True)
text(s,.57,5.64,12.2,.35,'FAIL001 · Bốn bước của giao dịch 23d39519',15,NAVY,True)
picture(s,ops,.55,6.00,12.23,.99,(290,1339,1378,1407))

def table(s,x,y,w,headers,rows,widths,rh=.52):
    th=.42
    for i,row in enumerate([headers]+rows):
        top=y if i==0 else y+th+(i-1)*rh
        height=th if i==0 else rh
        box(s,x,top,w,height,NAVY if i==0 else [SOFT,WHITE][i%2])
        offset=0
        for j,(v,frac) in enumerate(zip(row,widths)):
            cw=frac*w
            text(s,x+offset+.13,top+.012,cw-.25,height-.024,v,12 if i==0 else 14,
                 WHITE if i==0 else (NAVY if j==0 else BODY),i==0 or j==0)
            offset+=cw
        if i: box(s,x,top+height-.012,w,.012,EDGE)

s=base('Kiểm chứng tự động: đạt 14/14 yêu cầu phi chức năng','Kết quả kiểm thử')
for j,(k,v,a) in enumerate([('20/20','Lệnh đồng thời đúng kết quả\n10 thành công, 10 thiếu tiền',BLUE),('0,063 s','Thời gian chuyển tiền\ntại phân vị 95 (p95)',NAVY),('100%','Tổng tiền được bảo toàn\ntheo reconcile.py',GREEN),('0','Lỗi console hoặc HTTP\ntrên 10 màn hình',NAVY)]):
    x=.55+j*3.10
    box(s,x,1.62,2.93,1.49,SOFT)
    text(s,x+.15,1.68,2.63,.67,k,30,a,True)
    text(s,x+.15,2.36,2.63,.62,v,13)
table(s,.55,3.41,6.00,['KỊCH BẢN','KẾT QUẢ'],[
('Đồng thời · NFR-02','20 lệnh, không có số dư âm'),
('Idempotency · NFR-03','Gửi lại cùng lệnh chỉ ghi sổ một lần'),
('Saga rollback · FAIL001','Giải phóng toàn bộ 300.000 đ'),
('Dừng Report / Payment · NFR-04/05','Lỗi được cô lập theo dịch vụ'),
('SIGKILL · NFR-06','RecoveryJob tiếp tục giao dịch dở dang'),
('Đối chiếu 5 CSDL · reconcile.py','Tổng tiền trước và sau khớp nhau')],[.48,.52],.47)
text(s,6.82,3.42,5.96,.54,'Hàng đợi report.events',19,NAVY,True)
picture(s,UI/'10-rabbitmq-management.png',6.82,4.08,5.96,2.32,(35,138,655,379))
text(s,6.82,6.48,5.96,.34,'RabbitMQ Management · Trạng thái hàng đợi',13,MUTED)
s=base('Phân công nhóm & kết luận','Nhóm 23Nh11',preserve_case=True)
table(s,.55,1.60,12.23,['THÀNH VIÊN','MSSV','PHẠM VI PHỤ TRÁCH'],team,[.27,.17,.56],.61)
box(s,.55,5.39,12.23,1.44,NAVY)
text(s,.80,5.45,11.75,.78,'Cảm ơn Thầy và các bạn đã lắng nghe — Sẵn sàng Demo trực tiếp & Hỏi đáp (Q&A)',21,WHITE,True)
for x,w,value,url in [(.81,7.5,'GitHub · github.com/PBL6-cur-management/mini-banking-system','https://github.com/PBL6-cur-management/mini-banking-system'),(8.45,3.95,'Demo · http://localhost:8080','http://localhost:8080')]:
    t=text(s,x,6.30,w,.36,value,13,WHITE)
    t.click_action.hyperlink.address=url

def verify(path):
    with ZipFile(path) as archive:
        assert archive.testzip() is None
    reopened=Presentation(path)
    assert len(reopened.slides)==17
    actual=[]
    for i,slide in enumerate(reopened.slides,1):
        for shape in slide.shapes:
            assert shape.left>=0 and shape.top>=0
            assert shape.left+shape.width<=reopened.slide_width+2
            assert shape.top+shape.height<=reopened.slide_height+2
            if shape.shape_type==MSO_SHAPE_TYPE.PICTURE:
                iw,ih=shape.image.size
                assert abs(shape.width/shape.height/(iw/ih)-1)<.00001
                actual.append((i,shape.name,sha256(shape.image.blob).digest()))
    assert actual==expected_images
    assert Counter(i for i,_,_ in actual)==Counter([*range(3,13),13,13,14,14,15,15,16])
    print(f'{len(reopened.slides)} slides | {len(actual)} embedded image placements | 0 missing images | 100% aspect-ratio preservation | {path.stat().st_size:,} bytes')

if __name__=='__main__':
    deck.core_properties.title='Hệ thống Ngân hàng và Thanh toán Phân tán — MiniBank'
    deck.core_properties.author='Nhóm 23Nh11'
    deck.save(OUTPUT)
    verify(OUTPUT)


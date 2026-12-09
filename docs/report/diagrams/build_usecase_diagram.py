import math
from xml.sax.saxutils import escape
W,H=1380,820
o=[]
F="font-family=\"'Segoe UI', Arial, sans-serif\""
def ell_pt(cx,cy,rx,ry,tx,ty):
    dx,dy=tx-cx,ty-cy
    t=1/math.sqrt((dx/rx)**2+(dy/ry)**2)
    return cx+dx*t,cy+dy*t
def text(x,y,s,size=12.5,fill="#1E293B",w="500",anchor="middle"):
    o.append(f'<text x="{x}" y="{y}" {F} font-size="{size}" font-weight="{w}" fill="{fill}" text-anchor="{anchor}">{escape(s)}</text>')
UCS={}; SEGS=[]
def uc(key,cx,cy,rx,ry,lines,stroke,fill):
    o.append(f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="{fill}" stroke="{stroke}" stroke-width="1.8"/>')
    n=len(lines); y0=cy-(n-1)*8+4.5
    for i,l in enumerate(lines): text(cx,y0+i*16,l)
    UCS[key]=(cx,cy,rx,ry)
def line(p,q,dash=False,arrow=None,color="#475569"):
    m=' marker-end="url(#ar)"' if arrow else ''
    d=' stroke-dasharray="6 4"' if dash else ''
    o.append(f'<line x1="{p[0]:.1f}" y1="{p[1]:.1f}" x2="{q[0]:.1f}" y2="{q[1]:.1f}" stroke="{color}" stroke-width="1.5"{d}{m}/>')
def actor(x,y,l1,l2,color,stereo=None):
    o.append(f'<g stroke="{color}" stroke-width="2.2" fill="none" stroke-linecap="round"><circle cx="{x}" cy="{y-38}" r="11" fill="#EFF3FB"/>'
     f'<line x1="{x}" y1="{y-27}" x2="{x}" y2="{y+8}"/><line x1="{x-19}" y1="{y-17}" x2="{x+19}" y2="{y-17}"/>'
     f'<line x1="{x}" y1="{y+8}" x2="{x-15}" y2="{y+34}"/><line x1="{x}" y1="{y+8}" x2="{x+15}" y2="{y+34}"/></g>')
    yy=y+54
    if stereo: text(x,yy,stereo,11.5,"#475569","400"); yy+=16
    text(x,yy,l1,13.5,"#1E293B","700")
    if l2: text(x,yy+17,l2,12,"#475569","400")
def assoc(a,key):
    ax,ay=a; cx,cy,rx,ry=UCS[key]
    line((ax+26,ay),(cx-rx,cy)); SEGS.append(((ax+26,ay),(cx-rx,cy),key))
BL,GR,NV="#3048D9","#1D6A49","#0F2942"
o.append(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">')
o.append('<defs><marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1 L9 5 L1 9" fill="none" stroke="#475569" stroke-width="1.5"/></marker></defs>')
o.append(f'<rect width="{W}" height="{H}" fill="#FFFFFF"/>')
o.append('<rect x="240" y="32" width="880" height="756" rx="6" fill="#FAFBFE" stroke="#CBD5E1" stroke-width="1.8"/>')
text(680,62,"Hệ thống Ngân hàng số MiniBank",16,"#0F2942","700")
Y=lambda i:105+68*i; L=475; R=900; RX=165; RRX=155; RY=26
names=[("acc","Mở/Đóng tài khoản & Người nhận",BL,"#EFF6FF"),("trf","Chuyển tiền đơn & Chuyển theo lô",BL,"#EFF6FF"),("bill","Tra cứu & Thanh toán hóa đơn",BL,"#EFF6FF"),("cash","Xem dòng tiền 14 ngày & Lịch sử",BL,"#EFF6FF"),("login","Đăng ký, Đăng nhập & Hồ sơ",NV,"#F8FAFC"),("cus","Tra cứu & Quản lý khách hàng",GR,"#ECFDF5"),("tel","Nạp & Rút tiền mặt tại quầy",GR,"#ECFDF5"),("lock","Khóa / Mở khóa tài khoản",GR,"#ECFDF5"),("mon","Giám sát hệ thống & Giao dịch",GR,"#ECFDF5"),("rep","Báo cáo ngày & Thu hộ hóa đơn",GR,"#ECFDF5")]
for i,(k,t,s_,f) in enumerate(names): uc(k,L,Y(i),RX,RY,[t],s_,f)
E="#F8FAFC"
uc("refund",R,Y(1),RRX,RY,["Hoàn tiền tự động khi đối tác lỗi"],NV,E)
uc("rcpt",R,Y(3),RRX,RY,["In biên lai & Xuất sao kê"],NV,E)
uc("recov",R,Y(8),RRX,RY,["Xử lý giao dịch bị gián đoạn"],NV,E)
C=(125,Y(2)); S=(125,Y(7)); B=(1235,Y(2)+17)
for k in ["acc","trf","bill","cash","login"]: assoc(C,k)
for k in ["login","cus","tel","lock","mon","rep"]: assoc(S,k)
bx,by,rx,ry=UCS["bill"]
P=(bx+rx,by); Q=(B[0]-19,by); line(P,Q); SEGS.append((P,Q,"bill"))
def ext(ext_key,base_key):
    ex,ey,erx,ery=UCS[ext_key]; bx,by,brx,bry=UCS[base_key]
    p=(ex-erx,ey); q=(bx+brx,by)
    line(p,q,True,True)
    mx,my=(p[0]+q[0])/2,(p[1]+q[1])/2
    o.append(f'<rect x="{mx-30:.1f}" y="{my-18:.1f}" width="60" height="16" rx="3" fill="#FFFFFF"/>')
    text(round(mx,1),round(my-6,1),"«extend»",11,"#475569","500")
    SEGS.append((p,q,base_key)); SEGS.append((p,q,ext_key))
ext("refund","bill"); ext("rcpt","cash"); ext("recov","mon")
actor(*C,"Khách hàng",None,BL)
actor(*S,"Nhân viên ngân hàng",None,GR)
actor(*B,"Nhà cung cấp hóa đơn","EVN · Cấp nước · VNPT","#475569","«tác nhân ngoài»")
o.append('</svg>')
open(r"D:\Workspace\Nam5\KTHDV-Project-Banking\mini-banking-system\docs\report\diagrams\00-usecase-minibank.svg","w",encoding="utf-8").write("\n".join(o))
bad=0
for p,q,tk in SEGS:
    for k,(cx,cy,rx,ry) in UCS.items():
        if k==tk: continue
        for j in range(1,200):
            t=j/200; x=p[0]+(q[0]-p[0])*t; y=p[1]+(q[1]-p[1])*t
            if ((x-cx)/rx)**2+((y-cy)/ry)**2<0.999: print("CROSS",tk,k); bad+=1; break
print("ok; crossings:",bad, "PASS" if bad==0 else "FAIL")

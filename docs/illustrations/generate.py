"""BADRI pitch illustrations: editable SVG masters and matching 2560 x 1440 PNGs.

Run: python docs/illustrations/generate.py
Requires Pillow. Text and geometry below are the editable source of truth.
Ian Xiaohei image-generation drafts informed the visual language; final scientific
labels and drawings are constructed deterministically for accurate editing.
"""
from pathlib import Path
import math, random, html
from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent
W, H = 2560, 1440
BG, INK, MUTED = '#F7F2EE', '#2B2525', '#6E6565'
RED, BURG, BLUE, PURPLE, AMBER = '#C0182B', '#8A0A22', '#2F6BD8', '#8A4CD6', '#B67A14'
FONTDIR = Path('C:/Windows/Fonts')
FILES = ['01-the-gap', '02-what-badri-is', '03-into-the-skin', '04-one-reading', '05-catch-it-early']

class SmoothDraw:
    """Render at double resolution while keeping SVG / layout coordinates native."""
    def __init__(self, im): self.d=ImageDraw.Draw(im)
    def points(self, pts): return [(x*2,y*2) for x,y in pts]
    def box(self, b): return tuple(v*2 for v in b)
    def line(self, pts, fill, width, **kw): self.d.line(self.points(pts),fill=fill,width=width*2,**kw)
    def polygon(self, pts, fill): self.d.polygon(self.points(pts),fill=fill)
    def rounded_rectangle(self, b, r, fill, outline, width): self.d.rounded_rectangle(self.box(b),r*2,fill=fill,outline=outline,width=width*2)
    def ellipse(self,b,fill,outline,width): self.d.ellipse(self.box(b),fill=fill,outline=outline,width=width*2)
    def textlength(self,s,font): return self.d.textlength(s,font=font)
    def text(self,xy,s,font,**kw): self.d.text((xy[0]*2,xy[1]*2),s,font=font.font_variant(size=font.size*2),**kw)

class Canvas:
    def __init__(self, title):
        self.im = Image.new('RGB', (W*2, H*2), BG)
        self.d = SmoothDraw(self.im)
        self.svg = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
                    f'<title>{html.escape(title)}</title>', f'<rect width="2560" height="1440" fill="{BG}"/>']
        self.labels = []
    def line(self, pts, color=INK, width=4, dash=False):
        if dash:
            for a,b in zip(pts,pts[1:]):
                length=math.dist(a,b)
                for start in range(0,int(length),24):
                    end=min(start+12,length)
                    self.line([(a[0]+(b[0]-a[0])*t/length,a[1]+(b[1]-a[1])*t/length) for t in [start,end]],color,width)
            return
        self.d.line(pts,fill=color,width=width,joint='curve')
        points=' '.join(f'{x:.2f},{y:.2f}' for x,y in pts)
        self.svg.append(f'<polyline points="{points}" fill="none" stroke="{color}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round"/>')
    def poly(self, pts, fill=BG, color=INK, width=4):
        self.d.polygon(pts,fill=fill)
        self.line(pts+[pts[0]],color,width)
        points=' '.join(f'{x:.2f},{y:.2f}' for x,y in pts)
        self.svg.append(f'<polygon points="{points}" fill="{fill}" stroke="{color}" stroke-width="{width}" stroke-linejoin="round"/>')
    def rect(self,x,y,w,h,fill=BG,color=INK,r=20,width=4):
        self.d.rounded_rectangle((x,y,x+w,y+h),r,fill=fill,outline=color,width=width)
        self.svg.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{color}" stroke-width="{width}"/>')
    def ellipse(self,x,y,w,h,fill=BG,color=INK,width=4):
        self.d.ellipse((x,y,x+w,y+h),fill=fill,outline=color,width=width)
        self.svg.append(f'<ellipse cx="{x+w/2}" cy="{y+h/2}" rx="{w/2}" ry="{h/2}" fill="{fill}" stroke="{color}" stroke-width="{width}"/>')
    def text(self,x,y,s,size=38,color=INK,bold=False,align='left',hand=True):
        assert size>=28, s
        fontname=('segoeprb.ttf' if bold else 'segoepr.ttf') if hand else ('segoeuib.ttf' if bold else 'segoeui.ttf')
        font=ImageFont.truetype(str(FONTDIR/fontname),size)
        length=self.d.textlength(s,font=font)
        start=x-length if align=='right' else x-length/2 if align=='center' else x
        assert start>=35 and start+length<=2525, (s,start,length)
        self.d.text((start,y),s,font=font,fill=color,anchor='lt')
        # Font ascent puts SVG baseline below the top; use measured glyph top.
        top=font.getbbox(s)[1]
        family='Segoe Print' if hand else 'Segoe UI'
        self.svg.append(f'<text x="{start:.2f}" y="{y-top+font.getmetrics()[0]:.2f}" fill="{color}" font-family="{family}" font-size="{size}" font-weight="{700 if bold else 400}">{html.escape(s)}</text>')
        self.labels.append((s,size,start,y,length))
    def arrow(self,a,b,color=RED,width=5):
        self.line([a,b],color,width)
        angle=math.atan2(b[1]-a[1],b[0]-a[0])
        self.line([(b[0]-22*math.cos(angle-.5),b[1]-22*math.sin(angle-.5)),b,(b[0]-22*math.cos(angle+.5),b[1]-22*math.sin(angle+.5))],color,width)
    def curve(self,pts,color=RED,width=6):
        self.line(pts,color,width)
    def header(self,title,sub):
        self.text(1280,72,title,76,bold=True,align='center')
        self.text(1280,192,sub,34,MUTED,align='center',hand=False)
    def footer(self,evidence,scale=False):
        self.line([(100,1315),(2460,1317)],'#D8CECA',2)
        self.text(100,1340,evidence,28,MUTED,hand=False)
        self.text(100,1384,'Design target · Concept prototype, not a medical device.',28,MUTED,hand=False)
        if scale:
            self.text(2460,1384,'Illustrative scale · Needles drawn far larger than real.',28,MUTED,align='right',hand=False)
    def save(self,name):
        self.im=self.im.resize((W,H),Image.Resampling.LANCZOS)
        self.im.save(OUT/(name+'.png'))
        (OUT/(name+'.svg')).write_text('\n'.join(self.svg+['</svg>']),encoding='utf-8')
        return self

def bean(c,x,y,s=1,action='hold'):
    # Quiet, irregular black silhouette; white dot eyes and thin legs.
    p=[(x+u*s,y+v*s) for u,v in [(0,90),(3,44),(20,10),(54,0),(85,15),(99,60),(95,120),(77,151),(30,153),(7,135)]]
    c.poly(p,INK,INK,3)
    for a in [34,65]:c.ellipse(x+a*s,y+44*s,8*s,9*s,BG,BG,1)
    c.line([(x+30*s,y+150*s),(x+23*s,y+195*s),(x+7*s,y+198*s)],INK,5)
    c.line([(x+75*s,y+150*s),(x+89*s,y+194*s),(x+108*s,y+196*s)],INK,5)

def layer(c,x,y,w=420,h=110,kind='cover'):
    # Same rounded-square device vocabulary on every plate.
    fills={'cover':'#FFFDFC','module':BURG,'array':'#F0DAB3','adhesive':'#EDE3D7'}
    c.rect(x,y,w,h,fills[kind],INK,r=35,width=4)
    c.line([(x+20,y+h-17),(x+w-22,y+h-16)],INK,3)
    if kind=='cover':
        c.line([(x+w*.46,y+h*.47),(x+w*.58,y+h*.47)],RED,10)
    elif kind=='module':
        sx,sy=w/420,h/110
        for a,b in [(60,30),(180,23),(300,40)]:
            c.rect(x+a*sx,y+b*sy,65*sx,38*sy,'#CBB8AC',INK,r=3,width=3)
        c.line([(x+125*sx,y+50*sy),(x+178*sx,y+50*sy)],'#DAB881',3)
        c.line([(x+245*sx,y+50*sy),(x+298*sx,y+60*sy)],'#DAB881',3)
    elif kind=='array':
        # Representative needle silhouettes, never presented as a full array count.
        for i,col in enumerate([RED,BLUE,PURPLE,AMBER]):
            a=x+w*(.17+i*.22)
            half=min(11,w*.04)
            c.poly([(a-half,y+h-5),(a+half,y+h-5),(a,y+h+48)],col,INK,2)
    elif kind=='adhesive':
        c.rect(x+w*.22,y+20,w*.56,h-40,BG,INK,r=15,width=3)

def device(c,x,y,w=220):
    layer(c,x-18,y+68,w+36,70,'adhesive')
    layer(c,x+12,y+94,w-24,25,'array')
    layer(c,x,y+42,w,62,'module')
    layer(c,x,y,w,66,'cover')

def monitor(c,x,y,w=270,h=180):
    c.rect(x,y,w,h,BG,INK,r=15,width=4)
    c.line([(x+w*.5,y+h),(x+w*.5,y+h+40),(x+w*.23,y+h+40),(x+w*.77,y+h+40)],INK,4)
    c.line([(x+25,y+h*.7),(x+w*.28,y+h*.62),(x+w*.45,y+h*.67),(x+w*.65,y+h*.38),(x+w-25,y+h*.28)],RED,5)

def takeaway(c,s):
    c.text(1280,1190,s,62,BURG,bold=True,align='center')

def gap():
    c=Canvas('The gap between blood tests')
    c.header('The gap between blood tests','Emergency department · A fictional patient can change between routine checks')
    bean(c,163,326,1.05)
    c.line([(180,425),(130,466),(161,510)],INK,5)
    c.line([(261,420),(304,462),(295,510)],INK,5)
    c.rect(102,500,520,425,BG,INK,r=20)
    c.text(362,530,'Triage',50,bold=True,align='center')
    for y,s in [(615,'Fatima, 34'),(675,'Two months after childbirth'),(735,'Chills + fast breathing')]:c.text(133,y,s,32)
    c.text(133,803,'quick score 1 of 3',38,RED,bold=True)
    c.text(133,866,'No triage alarm',32,MUTED)
    c.rect(2015,500,440,425,BG,INK,r=20)
    c.text(2235,542,'Next vitals /',38,bold=True,align='center')
    c.text(2235,600,'blood draw',38,bold=True,align='center')
    monitor(c,2115,704,230,125)
    c.line([(670,685),(1970,685)],MUTED,3,dash=True)
    c.text(694,631,'Reassessment line',32,MUTED)
    pts=[(670+1260*t/100,884-530*(t/100)**1.6) for t in range(101)]
    c.curve(pts)
    t=(199/530)**(1/1.6);cross=670+1260*t
    c.ellipse(cross-10,675,20,20,RED,RED,1)
    c.text(1310,390,'Change happens here',40,RED,bold=True,align='center')
    c.arrow((1400,462),(cross,661))
    c.text(795,893,'Illustrative deterioration',31,RED)
    c.arrow((685,1020),(1950,1020),INK,4)
    c.text(1300,1053,'Hours between checks',40,align='center')
    takeaway(c,'Sepsis can be missed in the gap.')
    c.footer('Assumption · Fictional case and qualitative curve; no measured patient results or fixed ED check interval.')
    return c.save(FILES[0])

def what():
    c=Canvas('Disposable sensing, reusable electronics')
    c.header('One patch. Keep the electronics.','Disposable microneedle patch + reusable reader + clinician dashboard')
    bean(c,180,405,1.25)
    c.line([(204,505),(344,365),(426,357)],INK,5)
    c.line([(300,510),(390,415),(467,405)],INK,5)
    ys=[340,545,750,980]
    for kind,y in zip(['cover','module','array','adhesive'],ys):layer(c,450,y,455,110,kind)
    names=['Reader cover','Electronics module','Sensing array','Adhesive base']
    for i,(y,name) in enumerate(zip(ys,names)):
        c.line([(920,y+50),(1040,y+50)],INK,3)
        c.text(1070,y+12,name,43,bold=True)
        c.text(1070,y+78,'Reusable' if i<2 else 'Disposable',33,BURG if i<2 else RED)
    c.text(675,300,'Reusable reader',30,MUTED,align='center')
    c.text(675,920,'Disposable patch',30,MUTED,align='center')
    monitor(c,1935,480,390,260)
    c.text(2130,828,'Clinician dashboard',40,bold=True,align='center')
    c.arrow((1660,525),(1880,525))
    c.text(1770,445,'Bluetooth LE',30,MUTED,align='center')
    c.text(2130,924,'For ED clinicians',34,MUTED,align='center')
    takeaway(c,'Disposable sensing. Reusable electronics.')
    c.footer('Design target · Proposed layers and reuse; materials and assembly remain to be validated.',True)
    return c.save(FILES[1])

def skin():
    c=Canvas('Skin fluid, without a blood draw')
    c.header('Skin fluid, without a blood draw','The proposed tips stop in the dermis, above the larger blood vessels')
    # Anatomical diagram is explicitly conceptual, not a claim of vascular avoidance.
    c.rect(110,490,1130,95,'#EDD0C2',INK,r=4,width=3)
    c.rect(110,585,1130,345,'#F0DDD5',INK,r=4,width=3)
    c.rect(110,930,1130,150,'#EBD8AD',INK,r=4,width=3)
    layer(c,330,370,455,110,'array')
    for i,col in enumerate([RED,BLUE,PURPLE,AMBER]):
        x=400+i*105
        c.poly([(x-13,480),(x+13,480),(x,692)],'#DDD3C8',INK,3)
        c.poly([(x-5,646),(x+5,646),(x,692)],col,col,2)
    for x,y in [(230,747),(365,780),(580,754),(750,786),(885,745),(1020,785)]:
        c.ellipse(x,y,29,18,BG,'#A8978B',2)
    c.line([(180,866),(400,843),(620,868),(900,851),(1190,873)],BURG,14)
    c.line([(700,863),(772,899),(995,905)],BURG,8)
    c.text(138,511,'Epidermis',32)
    c.text(138,600,'Dermis',36,bold=True)
    c.text(138,976,'Fat',36)
    c.text(824,808,'Larger blood vessels',30,BURG)
    c.text(794,603,'Interstitial fluid',30)
    c.line([(800,649),(754,690)],INK,3)
    c.line([(805,494),(805,690)],RED,3)
    c.line([(792,494),(818,494)],RED,3)
    c.line([(792,690),(818,690)],RED,3)
    c.text(840,710,'0.7 mm',38,RED,bold=True)
    c.text(840,763,'Design target',28,MUTED)
    bean(c,1090,305,.65)
    c.line([(1094,364),(1046,407),(994,436)],INK,4)
    c.ellipse(934,420,75,75,BG,INK,4)
    c.line([(991,484),(1020,513)],INK,5)
    c.text(1230,1110,'14 needles: 2 per marker + 2 Ag/AgCl reference + 2 counter + 2 anchors',30,MUTED,align='right',hand=False)
    c.text(1395,318,'Why these early markers?',43,bold=True)
    rows=[('Lactate','Hour-1 sepsis bundle',RED,'Lactate oxidase → current'),
          ('IL-6','Peaks within 2 h',PURPLE,'Antibody sensor · under investigation'),
          ('Presepsin','Rises within 2–3 h',AMBER,'Affimer sensor · under investigation'),
          ('PCT','Rises within 2–4 h',BLUE,'Antibody sensor · under investigation')]
    for i,(name,timing,col,how) in enumerate(rows):
        y=425+i*160
        c.ellipse(1400,y+8,15,15,col,col,1)
        c.text(1440,y,name,39,col,bold=True)
        c.text(1735,y+2,timing,34,col)
        c.text(1440,y+62,how,30,MUTED,hand=False)
        if i:
            length=[0,210,310,410][i]
            c.line([(1735,y+51),(1735+length,y+51)],col,5)
    c.text(1400,1080,'CRP excluded: rises over 1–2 days',32,MUTED)
    takeaway(c,'Early markers. No blood draw.')
    c.footer('Literature timing as stated in repo · Skin-fluid performance unvalidated; interstitial fluid can lag blood.',True)
    return c.save(FILES[2])

def reading():
    c=Canvas('From needle to dashboard')
    c.header('From needle to dashboard','A proposed signal chain, repeated automatically')
    # Single left-to-right row, stages use the same precise terminology as the site.
    centers=[235,640,1055,1450,1880,2310]
    device(c,140,595,190)
    for i in range(1,5):
        x=centers[i]
        c.rect(x-98,604,196,130,'#EFE5DE',INK,r=12,width=4)
        for dx in [-65,-22,22,65]:
            c.line([(x+dx,588),(x+dx,605)],INK,3)
            c.line([(x+dx,734),(x+dx,751)],INK,3)
    # Switch mechanism operated by Xiaohei.
    c.line([(585,697),(680,633)],RED,5)
    for y in [635,660,685]:c.ellipse(575,y,9,9,INK,INK,1)
    bean(c,590,399,.7)
    c.line([(596,470),(562,510),(610,610)],INK,4)
    c.text(1055,646,'V / I',38,align='center')
    c.line([(1380,682),(1413,680),(1432,635),(1460,705),(1485,661),(1525,661)],RED,4)
    c.text(1880,646,'BLE',38,align='center')
    monitor(c,2210,596,200,145)
    for a,b in zip(centers,centers[1:]):c.arrow((a+125,670),(b-128,670))
    groups=[['Sensing array'],['8-channel selector'],['Potentiostat'],['Transimpedance amp'],['Controller +','Bluetooth LE'],['Clinician','dashboard']]
    for x,lines in zip(centers,groups):
        for j,s in enumerate(lines):c.text(x,805+j*52,s,32,bold=True,align='center')
    specs=[(640,['TI TMUX1108','A2 A1 A0']),(1055,['TI LMP91000','or equivalent']),
           (1450,['+ filtering']),(1880,['Seeed XIAO','nRF52840'])]
    for x,lines in specs:
        for j,s in enumerate(lines):c.text(x,933+j*44,s,30,MUTED,align='center',hand=False)
    c.text(235,489,'Every 5 min',38,RED,bold=True,align='center')
    c.text(2310,445,'Re-score',36,RED,bold=True,align='center')
    c.text(2310,501,'every 15 min',36,RED,bold=True,align='center')
    c.text(1280,1083,'Reference + counter connect directly to potentiostat',32,MUTED,align='center',hand=False)
    takeaway(c,'One sequence. Repeated automatically.')
    c.footer('Design target · Proposed components and intervals; no demonstrated sensing or transmission performance.',True)
    return c.save(FILES[3])

def early():
    c=Canvas('A clear rule, an alarm that climbs')
    c.header('A clear rule. An alarm that climbs.','Supports timely reassessment and escalation · Does not diagnose sepsis')
    c.text(115,300,'quick score · qSOFA (Sepsis-3)',41,bold=True)
    c.text(115,370,'1 point each',31,MUTED)
    for y,s in [(433,'Breathing ≥ 22/min'),(504,'Systolic BP ≤ 100 mmHg'),(575,'New confusion')]:
        c.ellipse(120,y+12,12,12,INK,INK,1)
        c.text(160,y,s,37)
    c.text(1075,300,'Alert if any rule is met',41,RED,bold=True)
    for y,s in [(381,'quick score ≥ 2'),(481,'Lactate ≥ 2 mmol/L + quick score ≥ 1'),(581,'Lactate ≥ 4 mmol/L')]:c.text(1075,y,s,37,bold=True)
    for y in [439,539]:c.text(1075,y,'OR',28,RED,hand=False)
    c.text(1075,650,'Demo alert thresholds',30,MUTED,hand=False)
    # Fictional dashboard trace exactly matches product.js LAC_LINE.
    c.text(115,741,'Fatima · fictional pitch case',36,bold=True)
    c.text(115,800,'quick score 1 of 3',30,MUTED)
    x0,x1,y0=155,960,1072
    def yy(v):return y0-(v-1.4)*230
    c.line([(x0,y0+10),(x1,y0+10)],MUTED,2)
    c.line([(x0,yy(2)),(x1,yy(2))],RED,3,dash=True)
    c.text(155,yy(2)-48,'Alert line · 2 mmol/L',29,RED)
    values=[1.6,1.7,1.75,1.85,2.1,2.3]
    pts=[(x0+i*(x1-x0)/5,yy(v)) for i,v in enumerate(values)]
    c.line(pts,INK,5)
    for x,y in pts:c.ellipse(x-8,y-8,16,16,RED if y<=yy(2) else INK,INK,1)
    c.text(x0-20,yy(1.6)+30,'1.6',30)
    c.text(x1,yy(2.3)-55,'2.3 mmol/L',30,RED,align='right')
    c.text(x0,1105,'0 min',28,MUTED)
    c.text(x1,1105,'25 min',28,MUTED,align='right')
    c.text(115,1160,'Alert at the next re-score',31,RED)
    c.text(115,1212,'Illustrative trend, not patient data',28,MUTED,hand=False)
    # Proposed policy: separate from the current engine's 5 + 10 minute timing.
    c.text(1170,742,'Proposed: page next if no acknowledgement',31,RED)
    xs=[1235,1600,1960,2320]
    for i,x in enumerate(xs):
        y=966-i*48
        c.line([(x-98,y+96),(x-98,y+126),(x+98,y+126)],INK,4)
        if i<3:
            c.arrow((x+112,y+60),(xs[i+1]-110,y+12))
            c.text((x+xs[i+1])/2,y-2,'5 min',29,RED,align='center')
    names=[['Ward nurse'],['ER doctor'],['Responsible','physician'],['ICU team']]
    for i,(x,lines) in enumerate(zip(xs,names)):
        y=966-i*48
        for j,s in enumerate(lines):c.text(x,y+28+j*42,s,30,bold=True,align='center')
    bean(c,1145,850,.4)
    c.line([(1183,877),(1215,855),(1230,836)],INK,3)
    c.ellipse(1218,812,37,29,BG,RED,3)
    c.text(1800,1140,'Pitch scenario: antibiotics within the first hour',30,BURG,align='center',hand=False)
    c.text(1800,1202,'Caught before her blood pressure fell.',37,BURG,bold=True,align='center')
    c.footer('Literature: qSOFA · Design targets: alert rules / escalation · Fictional case; engine timing differs.')
    c.text(2460,1384,'Full SOFA from blood tests follows.',28,MUTED,align='right',hand=False)
    return c.save(FILES[4])

def main():
    OUT.mkdir(exist_ok=True)
    canvases=[gap(),what(),skin(),reading(),early()]
    sheet=Image.new('RGB',(2560,2460),BG)
    d=ImageDraw.Draw(sheet)
    f=ImageFont.truetype(str(FONTDIR/'segoeuib.ttf'),40)
    d.text((80,45),'BADRI · Pitch illustration set',font=f,fill=INK)
    for i,c in enumerate(canvases):
        col,row=i%2,i//2
        x,y=70+col*1270,140+row*760
        thumb=c.im.resize((1152,648),Image.Resampling.LANCZOS)
        sheet.paste(thumb,(x,y))
        d.text((x,y+668),FILES[i],font=ImageFont.truetype(str(FONTDIR/'segoeui.ttf'),30),fill=MUTED)
    d.text((1340,1800),'5 views. One pitch story.',font=f,fill=BURG)
    sheet.save(OUT/'contact-sheet.png')
    # Layout QA data: exact text, font sizes and text bounds.
    import json
    (OUT/'layout-audit.json').write_text(json.dumps({name:c.labels for name,c in zip(FILES,canvases)},indent=2),encoding='utf-8')
    print('Created five 2560 x 1440 PNGs, five SVG masters and contact-sheet.png.')

if __name__=='__main__':main()

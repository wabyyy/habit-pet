entity('U','使用者',1500,1120)
entity('A','活動紀錄',800,680)
entity('H','習慣',800,1560)
entity('UN','計量單位',300,1120)
entity('HS','習慣排程',300,1990,weak=True)
entity('J','日記',950,230,weak=True)
entity('C','同意紀錄',2050,230,weak=True)
entity('P','寵物',2200,680)
entity('T','寵物種類',2720,680)
entity('I','寵物互動紀錄',2200,1560)
entity('F','飼料交易紀錄',1500,1990)

relation('rec','記錄',1150,880)
relation('mk','建立',1150,1360)
relation('chk','打卡',800,1120)
relation('mA','衡量',520,880)
relation('mH','衡量',520,1360)
relation('sch','安排於',330,1720,ident=True)
relation('fr','好友',1500,640)
relation('wr','撰寫',1120,450,ident=True)
relation('sg','簽署',1880,450,ident=True)
relation('ad','領養',1850,880)
relation('ex','執行',1850,1360)
relation('cl','分類',2460,680)
relation('rcv','接受',2200,1120)
relation('own','擁有',1500,1570)
relation('rw','獎勵',1130,1800)
relation('ded','扣款',1870,1800)

link('rec','U','1'); link('rec','A','N',total=True)
link('mk','U','1'); link('mk','H','N',total=True)
link('chk','A','M'); link('chk','H','N')
link('mA','UN','1'); link('mA','A','N',total=True)
link('mH','UN','1'); link('mH','H','N',total=True)
link('sch','H','1',total=True); link('sch','HS','N',total=True)
link('wr','U','1'); link('wr','J','N',total=True)
link('sg','U','1'); link('sg','C','N',total=True)
link('ad','U','1'); link('ad','P','N',total=True)
link('ex','U','1'); link('ex','I','N',total=True)
link('cl','T','1'); link('cl','P','N',total=True)
link('rcv','P','1'); link('rcv','I','N',total=True)
link('own','U','1'); link('own','F','N',total=True)
link('rw','H','1'); link('rw','F','N')
link('ded','I','1'); link('ded','F','1')
# recursive friendship: two lines from user to diamond
lines.append('<path d="M1440,1088 L1440,600 L1415,640" class="ln" fill="none"/>'.replace('L1440,600 L1415,640','L1440,640 L1415,640'))
lines.append('<path d="M1560,1088 L1560,640 L1585,640" class="ln" fill="none"/>')
labels.append('<text x="1365" y="760" class="card">M（邀請者）</text>')
labels.append('<text x="1635" y="760" class="card">N（受邀者）</text>')

# attributes
attr('U','使用者ID',1230,1050,key=True); attr('U','暱稱',1240,1120); attr('U','好友碼',1240,1190)
attr('U','時區',1760,1050); attr('U','頭像',1760,1120); attr('U','自我介紹',1760,1190)
attr('U','飼料餘額',1640,1330,derived=True)
attr('fr','狀態',1500,500); attr('fr','邀請時間',1340,545); attr('fr','回覆時間',1660,545)
attr('J','日期',800,110,partial=True); attr('J','心情',950,85); attr('J','內容',1100,110)
attr('C','條款版本',1880,110,partial=True); attr('C','隱私版本',2050,80,partial=True); attr('C','同意時間',2220,110)
attr('A','活動ID',590,560,key=True); attr('A','內容',710,520); attr('A','數量',850,505)
attr('A','活動時間',990,540); attr('A','送出時間',560,650); attr('A','備註',590,730)
attr('UN','單位ID',140,1010,key=True); attr('UN','代碼',110,1120); attr('UN','名稱',140,1230)
attr('chk','歸屬日期',1000,1015); attr('chk','名稱快照',1010,1090); attr('chk','圖示快照',1010,1160); attr('chk','型別快照',1000,1230)
attr('H','習慣ID',570,1585,key=True); attr('H','名稱',720,1750); attr('H','圖示',850,1775)
attr('H','時段',975,1760); attr('H','目標型別',1010,1500); attr('H','目標數量',990,1600)
attr('H','啟用狀態',590,1495); attr('H','連續天數',940,1430,derived=True)
attr('HS','星期',300,2130,partial=True)
attr('P','寵物ID',2080,540,key=True); attr('P','名字',2220,520); attr('P','經驗值',2360,545)
attr('P','領養時間',2420,775); attr('P','等級',2300,855,derived=True); attr('P','成長階段',2470,870,derived=True)
attr('T','種類ID',2620,550,key=True); attr('T','代碼',2780,550); attr('T','名稱',2890,680)
attr('T','說明',2800,810); attr('T','圖片',2640,810)
attr('I','互動ID',2420,1470,key=True); attr('I','類型',2450,1560); attr('I','經驗變化',2420,1650)
attr('I','互動時間',2300,1720); attr('I','好友餵食日期',2120,1720)
attr('F','交易ID',1270,2090,key=True); attr('F','數量變化',1410,2150); attr('F','原因',1590,2150)
attr('F','交易時間',1730,2090); attr('F','歸屬日期',1270,1960)

extra = []
extra.append('<text x="40" y="70" class="ttl">Habit Pet 概念 ERD（Chen 表示法）</text>')
extra.append('<text x="42" y="108" class="lg">11 個實體（3 個弱實體）、2 個多對多關係；pet_rules 為系統參數表，不列入。</text>')
lg = 2380; ly = 1880
extra.append(f'<rect x="{lg}" y="{ly}" width="590" height="345" fill="#fafafa" stroke="#999"/>')
extra.append(f'<text x="{lg+20}" y="{ly+35}" class="lg" font-weight="700">圖例</text>')
items = [
 (f'<rect x="{lg+20}" y="{ly+55}" width="70" height="30" class="ent"/>', '實體'),
 (f'<rect x="{lg+20}" y="{ly+95}" width="70" height="30" class="ent"/><rect x="{lg+25}" y="{ly+100}" width="60" height="20" class="ent"/>', '弱實體'),
 (f'<polygon points="{lg+55},{ly+135} {lg+90},{ly+152} {lg+55},{ly+169} {lg+20},{ly+152}" class="rel"/>', '關係（雙菱形＝識別關係）'),
 (f'<ellipse cx="{lg+55}" cy="{ly+192}" rx="35" ry="15" class="attr"/>', '屬性（底線＝主鍵，虛底線＝部分鍵）'),
 (f'<ellipse cx="{lg+55}" cy="{ly+232}" rx="35" ry="15" class="attr" stroke-dasharray="6 4"/>', '衍生屬性（不存，由函式計算）'),
 (f'<line x1="{lg+20}" y1="{ly+272}" x2="{lg+90}" y2="{ly+272}" class="ln" style="stroke-width:9"/><line x1="{lg+20}" y1="{ly+272}" x2="{lg+90}" y2="{ly+272}" style="stroke:#fff;stroke-width:4"/>', '雙線＝全部參與；單線＝部分參與'),
 ('', '紅字＝基數（1、N、M）'),
]
for i, (shape, t) in enumerate(items):
    extra.append(shape)
    extra.append(f'<text x="{lg+110}" y="{ly+77+i*40}" class="lg">{t}</text>')

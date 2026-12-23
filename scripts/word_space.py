"""The words you fly through between sections (src/js/crossing.js).

Takes real word vectors, keeps about a thousand everyday words in English and Arabic,
lays them out in three dimensions so that words with similar meanings stay close, and
notes for each section's word the ones nearest to it, with the real cosine similarity.

Data: ConceptNet Numberbatch 19.08 (Robyn Speer, Joshua Chin, Catherine Havasi), CC BY-SA 4.0
https://github.com/commonsense/conceptnet-numberbatch

  pip install numpy umap-learn wordfreq
  curl -s https://conceptnet.s3.amazonaws.com/downloads/2019/numberbatch/numberbatch-19.08.txt.gz | gunzip \\
    | awk '{split($1,a,"/"); if((a[3]=="ar"||a[3]=="en") && a[4]!~/_/) print; if(a[3]>"en") exit}' > enar.txt
  python scripts/word_space.py enar.txt
"""
import json, re, sys
from pathlib import Path
import numpy as np
import umap
import wordfreq

OUT = Path(__file__).resolve().parent.parent / 'public' / 'model' / 'words.json'
SECTIONS = ['home', 'work', 'about', 'ask', 'lab', 'contact']  # one word for each place on the page
ENGLISH = 780
# what the site is about, and enough of the rest of the world for the rest of the map
SEEDS = '''learn teach train model network brain neuron language word sentence translate speech read write book data
number count measure compute algorithm robot machine sensor camera image picture vision see eye light dark star night moon
desert sand horse wind sea mountain city street house search find answer question memory remember forget think idea reason
truth mistake error test experiment science code program software server cloud security alarm vehicle document contract
phone message friend team build design engineer create music art time future world travel map road speed run walk fall
climb balance health heart sleep sport food water fire earth voice listen talk explain doctor student school game'''.split()
LEAVE_OUT = set('''sex sexy porn fuck shit rape gay drug drugs nazi kill killed killer murder suicide god jesus christ church
bible gun guns weapon weapons war bomb slave naked bitch ass damn hell dick cock blah etc ain gonna wanna gotta dont didnt cant
wouldnt thats whats youre ive hes shes theyre isnt doesnt arent wasnt doin nothin com www http org inc ltd von der los las est une
les del usa cia fbi nfl nba espn cbs nbc bbc cnn fox ufc wwe ios mac ipad iphone aint lol omg wtf tits cum horny balls dead die
microsoft google audi bmw ibm skype linux https admin rangers ucla polo jeep nevada arizona vegas california broadway phoenix parole prison
convicted probation verdict indictment punishment penalty girlfriend boyfriend actress actor superstar celebrity medicare zombie nightmares
illnesses sickness burned burns ram cow stud pal squad collapse blew oops beg lies playoff derby earl
pays van'''.split())
ARABIC = '''عمل شغل وظيفة مهمة مشروع خدمة جهد بيت منزل دار سكن وطن شقة سؤال سأل طلب جواب إجابة استفسار مختبر معمل تجربة اختبار
بحث باحث علم عالم معرفة تعلم تعليم درس مدرسة جامعة طالب معلم كتاب قراءة كتابة كلمة كلام لغة جملة حرف ترجمة معنى قصة خبر رسالة
اتصال تواصل هاتف بريد صديق فريق لقاء علاقة ارتباط حول تقريبا بخصوص حوالي عن وصف تعريف معلومات بيانات رقم عدد حساب رياضيات قياس
نموذج شبكة عقل دماغ ذاكرة ذكاء فكرة تفكير حقيقة خطأ سبب نتيجة حل مشكلة خوارزمية حاسوب برنامج برمجة شفرة آلة روبوت كاميرا صورة
رؤية عين نظر ضوء نور ظلام ليل نهار شمس قمر نجم سماء أرض صحراء رمل ريح بحر ماء نار جبل نهر مطر حصان جمل طائر شجرة مدينة شارع
طريق سيارة سفر رحلة خريطة سرعة حركة مشي توازن قوة وقت ساعة يوم سنة مستقبل ماضي تاريخ عالم سلام أمن حماية إنذار قفل مفتاح باب
نافذة جدار وثيقة عقد قانون تقرير ملف مكتب شركة سوق مال صحة طب طبيب مستشفى قلب نوم رياضة لعبة طعام قهوة خبز موسيقى صوت فن لون
رسم تصميم هندسة مهندس بناء صناعة تقنية إنسان شخص رجل امرأة طفل أم أب أخ عائلة حياة حلم أمل فرح خوف حب'''.split()


def load(path):
    words, rows = [], []
    with open(path) as f:
        for line in f:
            p = line.rstrip().split(' ')
            if len(p) == 301:
                words.append(p[0][3:]); rows.append(np.array(p[1:], dtype=np.float16))
    m = np.array(rows, dtype=np.float32)
    return {w: i for i, w in enumerate(words)}, m / (np.linalg.norm(m, axis=1, keepdims=True) + 1e-9)


def same(a, b):  # two forms of one word: ask, asked, asking
    k = min(len(a), len(b), 5)
    return a[:k] == b[:k] if k > 3 else a in (b + 's', b + 'ed', b + 'ing') or b in (a + 's', a + 'ed', a + 'ing')


def choose(ix, m):
    common = [w for w in wordfreq.top_n_list('en', 12000) if re.fullmatch('[a-z]{3,11}', w) and 'en/' + w in ix and w not in LEAVE_OUT]
    vec = m[[ix['en/' + w] for w in common]]
    kept, near = [], []
    def add(w):
        v = m[ix['en/' + w]]
        if w in kept or any(same(w, k) and v @ n > 0.45 for k, n in zip(kept, near)) or near and max(v @ n for n in near) > 0.93: return
        kept.append(w); near.append(v)
    for w in SECTIONS + SEEDS: add(w)
    # each theme brings in its nearest words, a few at a time, until there are enough
    order = [np.argsort(-(vec @ m[ix['en/' + s]])) for s in SECTIONS * 3 + SEEDS]
    for k in range(1, 60):
        for o in order:
            if len(kept) < ENGLISH: add(common[o[k]])
    arabic = list(dict.fromkeys(w for w in ARABIC if 'ar/' + w in ix))
    print(len(kept), 'English,', len(arabic), 'Arabic; not in the data:', [w for w in ARABIC if 'ar/' + w not in ix])
    return ['en/' + w for w in kept] + ['ar/' + w for w in arabic]


def main():
    ix, m = load(sys.argv[1]); keys = choose(ix, m); v = m[[ix[k] for k in keys]]; words = [k[3:] for k in keys]; n = len(keys); sim = v @ v.T
    p = umap.UMAP(n_components=3, n_neighbors=12, min_dist=0.55, spread=1.6, metric='cosine', random_state=7).fit_transform(v)
    p -= np.median(p, axis=0); r = np.linalg.norm(p, axis=1); p *= (np.argsort(np.argsort(r)) + 1)[:, None] ** (1 / 2.6) / n ** (1 / 2.6) / r[:, None]  # an even ball, keeping who is next to whom
    for _ in range(160):  # and room for each to be read
        d = p[:, None] - p[None]; q = np.linalg.norm(d, axis=2) + np.eye(n); push = np.clip(0.125 - q, 0, None) / q; p += 0.35 * (d * push[..., None]).sum(1); r = np.linalg.norm(p, axis=1, keepdims=True); p /= np.maximum(r, 1)
    nearest = {}
    for i, s in enumerate(SECTIONS):
        o = [j for j in np.argsort(-sim[i]) if j != i]; en = [j for j in o if keys[j][:2] == 'en'][:5]; ar = [j for j in o if keys[j][:2] == 'ar'][:3]
        nearest[s] = [[int(j), round(float(sim[i, j]), 2)] for j in sorted(en + ar, key=lambda j: -sim[i, j])]
        print(s, [(words[j], c) for j, c in nearest[s]])
    links = set()
    for i in range(n):
        for j in np.argsort(-sim[i])[1:3]: links.add((min(i, int(j)), max(i, int(j))))
    OUT.write_text(json.dumps({'words': words, 'arabic': sum(k[:2] == 'en' for k in keys), 'at': np.round(p * 1000).astype(int).ravel().tolist(), 'links': [x for l in sorted(links) for x in l], 'near': nearest}, ensure_ascii=False, separators=(',', ':')))
    print(n, 'words,', len(links), 'links,', OUT.stat().st_size, 'bytes')


if __name__ == '__main__':
    main()

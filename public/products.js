/*
 * Каталог «Киото Хобби». Единственный источник данных для сайта, страниц моделей и API заявок.
 * Формат строки:  категория|артикул Tamiya|масштаб|название
 * После правки каталога выполните:  npm run build   (страницы /p/*.html и sitemap.xml пересоберутся).
 * Русские слова для поиска добавляются автоматически из таблицы ALIASES ниже.
 */
(function () {
  'use strict';

  var CATS = { cars: 'Автомобили', air: 'Авиация', mil: 'Военная техника', moto: 'Мототехника', tools: 'Инструменты', mat: 'Краски, клей, аксессуары' };
  var SHORT = { cars: 'Автомобили', air: 'Авиация', mil: 'Военная техника', moto: 'Мототехника', tools: 'Инструменты', mat: 'Материалы' };

  var RAW = `cars|24108|1:24|Mitsubishi GTO Twin Turbo
cars|24186|1:24|Porsche 911 GT1
cars|24345|1:24|Mercedes-AMG GT3
cars|24375|1:24|Mazda Savanna RX-7
cars|24078|1:24|Nissan Silvia K's
cars|24235|1:24|Austin Mini Cooper 1275S Mk.I
cars|24090|1:24|Nissan Skyline GT-R
cars|24300|1:24|Nissan GT-R
cars|24341|1:24|Nissan Skyline GT-R (R32) NISMO-Custom
cars|24210|1:24|Nissan Skyline GT-R V-spec (R34)
cars|24335|1:24|Nissan Skyline 2000 GT-R Street-Custom
cars|24374|1:24|Nissan Skyline Sedan 2000 Turbo GT-ES
cars|24351|1:24|Toyota GR Supra
cars|24344|1:24|Honda NSX
cars|24100|1:24|Honda NSX (1990)
cars|25415|1:24|Citroën 2 CV (Limited Edition)
air|61119|1:48|Supermarine Spitfire Mk.I
air|61118|1:48|Grumman F-14D Tomcat
air|61117|1:48|Messerschmitt Bf109 G-6
air|61103|1:48|Mitsubishi A6M5/5a Zero (Zeke)
air|61108|1:48|Mitsubishi A6M3/3a Zero Fighter (Zeke)
air|61113|1:48|Ilyushin Il-2 Shturmovik
air|61120|1:48|Lockheed P-38F/G Lightning
air|61063|1:48|Messerschmitt Bf109 E-4/7 Trop
air|61040|1:48|North American P-51D Mustang (8th AF)
air|61044|1:48|North American F-51D Mustang (Korean War)
air|61061|1:48|Vought F4U-1D Corsair
air|60322|1:32|North American P-51D Mustang
mil|35146|1:35|German Tiger I Late Version
mil|35360|1:35|U.S. Light Tank M3 Stuart Late Production
mil|35168|1:35|JGSDF Type 74 Tank Winter Version
mil|35251|1:35|M4A3 Sherman 105mm Howitzer
mil|35374|1:35|Panzerkampfwagen IV Ausf.F
mil|35345|1:35|Panther Ausf.D
mil|35295|1:35|German Jagdtiger Early Production
mil|35203|1:35|German Jagdpanther Late Version
mil|35252|1:35|German King Tiger (Ardennes Front)
mil|35169|1:35|German King Tiger (Porsche Turret)
mil|35176|1:35|German Panther Type G Late Version
mil|35285|1:35|German Hetzer Mid Production
mil|35387|1:35|Leopard 2 A7V
mil|35120|1:35|U.S. M48A3 Patton Heavy Tank
moto|14144|1:12|Honda CB1000F
moto|14133|1:12|Yamaha YZF-R1M
moto|14130|1:12|Repsol Honda RC213V '14
moto|14138|1:12|Honda CBR1000RR-R Fireblade SP
moto|14121|1:12|Honda NSR500 '84
moto|14006|1:12|Honda CB750F
moto|14113|1:12|Honda RC166 GP Racer
moto|14142|1:12|Honda Dax125 (Limited Edition)
moto|14014|1:12|Honda RS1000 Endurance Racer (Limited Edition)
tools|74001|—|Side Cutter for Plastic
tools|74035|—|Sharp Pointed Side Cutter for Plastic
tools|74093|—|Modeler's Side Cutter
tools|74123|—|Sharp Pointed Side Cutter (Slim Jaw)
tools|74129|—|Craft Side Cutter
tools|74124|—|Craft Scissors
tools|74068|—|Scissors for Photo-Etched Parts
tools|74157|—|HG Tweezer Grip Scissors
tools|74004|—|Straight Tweezers
tools|74094|—|Craft Saws (Thin)
tools|74040|—|Modeler's Knife
mat|87038|—|Extra Thin Cement 40 ml
mat|87012|—|Cement 20 ml
mat|87236|—|Extra Thin Cement (Low Odor)
mat|87134|—|Limonene Cement (Extra Thin)
mat|87078|—|Craft Bond
mat|87095|—|Putty (White)
mat|87030|—|Masking Tape 6 mm
mat|85008|—|TS-8 Italian Red (spray)
mat|85014|—|TS-14 Black (spray)
mat|85026|—|TS-26 Pure White (spray)
mat|85017|—|TS-17 Gloss Aluminum (spray)
mat|73004|—|Display Case C`;

  // Поиск по-русски: ключ (латиница, в нижнем регистре) -> русские слова. Буква «ё» везде записана как «е».
  var ALIASES = {
    'tamiya': 'тамия', 'limited': 'лимитированная ограниченная серия',
    'mitsubishi': 'мицубиси мицубиши', 'gto': 'гто', 'porsche': 'порше', 'mercedes': 'мерседес', 'amg': 'амг',
    'mazda': 'мазда', 'savanna': 'саванна', 'rx-7': 'рх-7 рх7', 'nissan': 'ниссан', 'silvia': 'сильвия',
    'austin': 'остин', 'mini': 'мини', 'cooper': 'купер', 'skyline': 'скайлайн', 'gt-r': 'гт-р гтр', 'nismo': 'нисмо',
    'toyota': 'тойота', 'supra': 'супра', 'honda': 'хонда', 'nsx': 'нсх', 'citroën': 'ситроен', '2 cv': '2cv',
    'spitfire': 'спитфайр', 'supermarine': 'супермарин', 'grumman': 'грумман', 'tomcat': 'томкэт томкат',
    'messerschmitt': 'мессершмитт мессер', 'zero': 'зеро', 'zeke': 'зик', 'ilyushin': 'ильюшин', 'il-2': 'ил-2 ил2',
    'shturmovik': 'штурмовик', 'lockheed': 'локхид', 'lightning': 'лайтнинг молния', 'north american': 'норт америкен',
    'mustang': 'мустанг', 'vought': 'воут', 'corsair': 'корсар', 'tiger': 'тигр', 'king tiger': 'королевский тигр',
    'stuart': 'стюарт', 'type 74': 'тип 74', 'winter': 'зимний', 'sherman': 'шерман', 'howitzer': 'гаубица',
    'panzerkampfwagen': 'панцер', 'panther': 'пантера', 'jagdtiger': 'ягдтигр', 'jagdpanther': 'ягдпантера',
    'hetzer': 'хетцер', 'leopard': 'леопард', 'patton': 'паттон', 'german': 'германский немецкий', 'u.s.': 'сша американский',
    'yamaha': 'ямаха', 'repsol': 'репсол', 'fireblade': 'файрблейд', 'racer': 'гоночный', 'endurance': 'эндуранс',
    'cutter': 'кусачки бокорезы бокорез', 'scissors': 'ножницы', 'tweezer': 'пинцет', 'saws': 'пила пилка', 'knife': 'нож',
    'cement': 'клей цемент', 'limonene': 'лимонен', 'craft bond': 'клей', 'putty': 'шпатлевка', 'masking tape': 'малярная лента скотч',
    'spray': 'спрей аэрозоль краска', 'red': 'красный', 'black': 'черный', 'white': 'белый', 'aluminum': 'алюминий',
    'display case': 'витрина кейс бокс'
  };
  var CAT_WORDS = {
    cars: 'авто автомобиль машина', air: 'самолет авиация истребитель', mil: 'танк бронетехника техника военная',
    moto: 'мотоцикл мото байк', tools: 'инструмент инструменты', mat: 'материалы расходники аксессуары'
  };

  function norm(s) { return String(s).toLowerCase().replace(/ё/g, 'е'); }

  var P = RAW.split('\n').map(function (line) {
    var f = line.split('|');
    var p = { c: f[0], id: f[1], s: f[2], n: f[3] };
    var name = norm(p.n), ru = [];
    Object.keys(ALIASES).forEach(function (k) { if (name.indexOf(k) !== -1) ru.push(ALIASES[k]); });
    p.k = norm([p.n, p.id, p.s === '—' ? '' : p.s, SHORT[p.c], CAT_WORDS[p.c], ru.join(' ')].join(' '));
    return p;
  });

  var PILL = function (p) { return p.s !== '—' ? p.s : (p.c === 'tools' ? 'Инструмент' : 'Материалы'); };

  globalThis.KH_DATA = { CATS: CATS, SHORT: SHORT, P: P, PILL: PILL, norm: norm };
})();

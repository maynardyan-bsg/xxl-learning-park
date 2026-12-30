// Original pinyin course content arranged from sounds to complete syllables.
window.PINYIN_COURSE = [
  {
    id:'initials', title:'声母', subtitle:'声母在音节开头，发音要轻而短。', cards:[
      {symbol:'b',sound:'bā',example:'八',note:'双唇轻轻闭合，再放开。'},
      {symbol:'p',sound:'pǎo',example:'跑',note:'双唇闭合后送出一口气。'},
      {symbol:'m',sound:'mā',example:'妈',note:'双唇闭合，让声音从鼻子出来。'},
      {symbol:'f',sound:'fēi',example:'飞',note:'上齿轻轻碰下唇。'},
      {symbol:'d',sound:'dà',example:'大',note:'舌尖轻碰上齿龈，再放开。'},
      {symbol:'t',sound:'tā',example:'他',note:'舌尖轻碰上齿龈，再送气。'},
      {symbol:'n',sound:'nǐ',example:'你',note:'舌尖碰上齿龈，声音从鼻子出来。'},
      {symbol:'l',sound:'lái',example:'来',note:'舌尖碰上齿龈，声音从两边出来。'},
      {symbol:'g',sound:'gē',example:'哥',note:'舌根抬起，轻轻挡住气流。'},
      {symbol:'k',sound:'kāi',example:'开',note:'舌根抬起，送出一口气。'},
      {symbol:'h',sound:'hǎo',example:'好',note:'气流从喉咙轻轻出来。'},
      {symbol:'j',sound:'jī',example:'鸡',note:'舌面抬起，发音轻而短。'},
      {symbol:'q',sound:'qī',example:'七',note:'舌面抬起，发音时送气。'},
      {symbol:'x',sound:'xiǎo',example:'小',note:'舌面抬起，气流轻轻通过。'},
      {symbol:'zh',sound:'zhī',example:'知',note:'舌尖向上翘，发音短而清楚。'},
      {symbol:'ch',sound:'chī',example:'吃',note:'舌尖向上翘，发音时送气。'},
      {symbol:'sh',sound:'shū',example:'书',note:'舌尖向上翘，气流从舌边经过。'},
      {symbol:'r',sound:'rì',example:'日',note:'舌尖向上翘，声带振动。'},
      {symbol:'z',sound:'zì',example:'字',note:'舌尖靠近上齿背，发音短促。'},
      {symbol:'c',sound:'cǎo',example:'草',note:'舌尖靠近上齿背，发音时送气。'},
      {symbol:'s',sound:'sì',example:'四',note:'舌尖靠近上齿背，气流细细通过。'},
      {symbol:'y',sound:'yī',example:'一',note:'常用来帮助“i、ü”开头的音节拼写。'},
      {symbol:'w',sound:'wǔ',example:'五',note:'常用来帮助“u”开头的音节拼写。'}
    ],
    quiz:[
      {prompt:'“bā（八）”的声母是什么？',options:['b','p','m'],answer:'b',hint:'听音节开头的声音。'},
      {prompt:'“shū（书）”的声母是什么？',options:['s','sh','ch'],answer:'sh',hint:'注意这是翘舌音，舌尖要向上翘。'},
      {prompt:'“mā（妈）”的声母是什么？',options:['m','n','b'],answer:'m',hint:'双唇闭合，声音从鼻子出来。'},
      {prompt:'“fēi（飞）”的声母是什么？',options:['f','p','b'],answer:'f',hint:'上齿轻轻碰下唇吹气。'},
      {prompt:'“lái（来）”的声母是什么？',options:['l','n','r'],answer:'l',hint:'舌尖碰上齿龈，声音从两边出来。'},
      {prompt:'“zì（字）”的声母是平舌音还是翘舌音？',options:['z（平舌）','zh（翘舌）','c（平舌）'],answer:'z（平舌）',hint:'舌尖靠近上齿背，不往上翘。'},
      {prompt:'“jī（鸡）”的声母是什么？',options:['j','q','x'],answer:'j',hint:'舌面抬起，不送气，发音轻而短。'},
      {prompt:'“wǔ（五）”开头的声母是什么？',options:['w','y','u'],answer:'w',hint:'常用来帮助 u 开头的音节拼写。'}
    ]
  },
  {
    id:'finals', title:'韵母', subtitle:'韵母在音节里和声母相拼，也可以单独成音节。', cards:[
      {symbol:'a',sound:'ā',example:'阿',note:'单韵母，嘴巴自然张开。'},
      {symbol:'o',sound:'ō',example:'喔',note:'单韵母，嘴唇拢圆。'},
      {symbol:'e',sound:'é',example:'鹅',note:'单韵母，嘴角稍向两边。'},
      {symbol:'i',sound:'yī',example:'衣',note:'单韵母，嘴角向两边展开。'},
      {symbol:'u',sound:'wū',example:'屋',note:'单韵母，嘴唇收圆向前。'},
      {symbol:'ü',sound:'yú',example:'鱼',note:'单韵母，嘴唇收圆，舌位像发“i”。'},
      {symbol:'ai',sound:'ài',example:'爱',note:'从“a”滑向“i”。'},
      {symbol:'ei',sound:'fēi',example:'飞',note:'从“e”滑向“i”。'},
      {symbol:'ui',sound:'huí',example:'回',note:'“ui”常见于“回、会”等音节。'},
      {symbol:'ao',sound:'hǎo',example:'好',note:'从“a”滑向“o”。'},
      {symbol:'ou',sound:'kǒu',example:'口',note:'从“o”滑向“u”。'},
      {symbol:'iu',sound:'liù',example:'六',note:'“iu”常见于“六、球”等音节。'},
      {symbol:'ie',sound:'xiě',example:'写',note:'从“i”滑向“e”。'},
      {symbol:'üe',sound:'yuè',example:'月',note:'“üe”可以和“n、l、j、q、x”相拼；写“yuè”时省略ü上两点。'},
      {symbol:'er',sound:'ér',example:'儿',note:'特殊韵母“er”，可以单独成音节。'},
      {symbol:'an',sound:'ān',example:'安',note:'以“n”收尾，舌尖轻碰上齿龈。'},
      {symbol:'en',sound:'rén',example:'人',note:'以“n”收尾，声音从鼻腔出来。'},
      {symbol:'in',sound:'yīn',example:'音',note:'“i”后面接鼻音“n”。'},
      {symbol:'un',sound:'lún',example:'轮',note:'“u”后面接鼻音“n”。'},
      {symbol:'ün',sound:'yún',example:'云',note:'“ü”后面接鼻音“n”，和“un”分清楚。'},
      {symbol:'ang',sound:'fáng',example:'房',note:'以鼻音“ng”收尾。'},
      {symbol:'eng',sound:'dēng',example:'灯',note:'以鼻音“ng”收尾，口形比“ang”更收。'},
      {symbol:'ing',sound:'xīng',example:'星',note:'“i”后面接鼻音“ng”。'},
      {symbol:'ong',sound:'lóng',example:'龙',note:'以鼻音“ng”收尾，嘴唇收圆。'}
    ],
    quiz:[
      {prompt:'“爱 ài”的韵母是什么？',options:['ai','ei','ao'],answer:'ai',hint:'听一听音节后面从“a”滑向哪个音。'},
      {prompt:'“月 yuè”的韵母是什么？',options:['üe','ie','ui'],answer:'üe',hint:'“月”的音节里，声母后面是带两点的韵母。'},
      {prompt:'“kǒu（口）”的韵母是什么？',options:['ou','ao','iu'],answer:'ou',hint:'声音从“o”滑向“u”。'},
      {prompt:'“hǎo（好）”的韵母是什么？',options:['ao','ou','ai'],answer:'ao',hint:'声音从“a”滑向“o”。'},
      {prompt:'“rén（人）”的韵母是前鼻音还是后鼻音？',options:['en','eng','in'],answer:'en',hint:'以 n 收尾，舌尖轻碰上齿龈。'},
      {prompt:'“fáng（房）”的韵母是什么？',options:['ang','an','eng'],answer:'ang',hint:'嘴巴张大，以后鼻音 ng 收尾。'},
      {prompt:'“xīng（星）”的韵母是什么？',options:['ing','in','eng'],answer:'ing',hint:'i 后面接的是后鼻音 ng。'},
      {prompt:'“ér（儿）”是什么韵母？',options:['er（特殊韵母）','en','ei'],answer:'er（特殊韵母）',hint:'它带卷舌，可以单独成音节。'}
    ]
  },
  {
    id:'tones', title:'四声调', subtitle:'声调不同，读音和意思也可能不同。', cards:[
      {symbol:'一声 ˉ',sound:'bā',example:'八',note:'声音平平的，像平稳地走。'},
      {symbol:'二声 ˊ',sound:'bá',example:'拔',note:'声音从低往高扬起来。'},
      {symbol:'三声 ˇ',sound:'bǎ',example:'把',note:'声音先低下来，再向上拐。'},
      {symbol:'四声 ˋ',sound:'bà',example:'爸',note:'声音从高处快速降下来。'}
    ],
    quiz:[
      {prompt:'“bǎ（把）”是第几声？',options:['一声','二声','三声','四声'],answer:'三声',hint:'听听声音是不是先低下来，再向上拐。'},
      {prompt:'“mā（妈）”是第几声？',options:['一声','二声','三声','四声'],answer:'一声',hint:'一声平平的，声音保持平稳。'},
      {prompt:'“bá（拔）”是第几声？',options:['一声','二声','三声','四声'],answer:'二声',hint:'二声从低往高扬起来，像提问“啊？”。'},
      {prompt:'“bà（爸）”是第几声？',options:['一声','二声','三声','四声'],answer:'四声',hint:'四声从高处快速往下降。'},
      {prompt:'“mǎ（马）”是第几声？',options:['一声','二声','三声','四声'],answer:'三声',hint:'声音先向下拐个弯，再轻轻上扬。'},
      {prompt:'“táng（糖）”是第几声？',options:['一声','二声','三声','四声'],answer:'二声',hint:'读读“糖 táng”，声音往上扬。'},
      {prompt:'“yī（一）”标平平的一声，声音怎么走？',options:['平平的','往上扬','往下掉'],answer:'平平的',hint:'一声像平稳的小汽车直直开。'}
    ]
  },
  {
    id:'whole', title:'整体认读音节', subtitle:'这些音节要整体认读，不拆开拼。', cards:[
      {symbol:'zhi',sound:'zhī',example:'知',note:'整体认读，不能拆成“zh-i”。'},
      {symbol:'chi',sound:'chī',example:'吃',note:'整体认读，不能拆成“ch-i”。'},
      {symbol:'shi',sound:'shí',example:'十',note:'整体认读，不能拆成“sh-i”。'},
      {symbol:'ri',sound:'rì',example:'日',note:'整体认读。'},
      {symbol:'zi',sound:'zì',example:'字',note:'整体认读，注意和“zh、ch、sh”区分。'},
      {symbol:'ci',sound:'cì',example:'次',note:'整体认读。'},
      {symbol:'si',sound:'sì',example:'四',note:'整体认读。'},
      {symbol:'yi',sound:'yī',example:'一',note:'整体认读。'},
      {symbol:'wu',sound:'wǔ',example:'五',note:'整体认读。'},
      {symbol:'yu',sound:'yú',example:'鱼',note:'整体认读，书写时“ü”上两点省略。'},
      {symbol:'ye',sound:'yè',example:'叶',note:'整体认读。'},
      {symbol:'yue',sound:'yuè',example:'月',note:'整体认读。'},
      {symbol:'yuan',sound:'yuán',example:'圆',note:'整体认读。'},
      {symbol:'yin',sound:'yīn',example:'音',note:'整体认读。'},
      {symbol:'yun',sound:'yún',example:'云',note:'整体认读。'},
      {symbol:'ying',sound:'yīng',example:'鹰',note:'整体认读。'}
    ],
    quiz:[
      {prompt:'“zhi”属于哪一类？',options:['整体认读音节','两拼音节','三拼音节'],answer:'整体认读音节',hint:'它要连起来读，不拆成声母和韵母。'},
      {prompt:'下面哪个是整体认读音节？',options:['yue','nü','qia'],answer:'yue',hint:'“月 yuè”的拼音要整体认读。'},
      {prompt:'下面哪个是整体认读音节？',options:['shi','sha','shao'],answer:'shi',hint:'整体认读不能拆开拼读。'},
      {prompt:'“yú（鱼）”的拼音属于哪一类？',options:['整体认读音节','两拼音节','三拼音节'],answer:'整体认读音节',hint:'书写时 ü 上两点要省略。'},
      {prompt:'“yīng（鹰）”要怎么读？',options:['整体直接读 yīng','拆成 y 和 ing'],answer:'整体直接读 yīng',hint:'ying 是 16 个整体认读音节之一。'},
      {prompt:'下面哪个不是整体认读音节？',options:['jia','zi','yuan'],answer:'jia',hint:'jia 是由 j-i-a 拼成的三拼音节。'},
      {prompt:'“yún（云）”对应的整体认读音节是？',options:['yun','ying','yin'],answer:'yun',hint:'听一听“白云”的“云”。'}
    ]
  },
  {
    id:'two-spelling', title:'两拼音节', subtitle:'声母和韵母碰在一起，合成一个音节。', cards:[
      {symbol:'b + a → ba',sound:'bā',example:'八',note:'声母“b”轻短，韵母“a”读清楚，连起来读“bā”。'},
      {symbol:'m + ao → mao',sound:'māo',example:'猫',note:'声母“m”和韵母“ao”连起来读“māo”。'},
      {symbol:'m + a → ma',sound:'mā',example:'妈',note:'声母“m”和韵母“a”连起来读“mā”。'}
    ],
    quiz:[
      {prompt:'“m + ao”合起来是什么？',options:['mao','mou','mei'],answer:'mao',hint:'把声母“m”和韵母“ao”连起来。'},
      {prompt:'两拼音节由哪两部分组成？',options:['声母 + 韵母','声母 + 介母 + 韵母','两个声母'],answer:'声母 + 韵母',hint:'两拼只有前后两部分。'},
      {prompt:'“b + a”合起来是什么？',options:['ba','bo','bi'],answer:'ba',hint:'声母 b 轻短，韵母 a 读响亮。'},
      {prompt:'“m + a”合起来是什么？',options:['ma','mo','me'],answer:'ma',hint:'妈妈的“妈”就是由 m 和 a 拼成的。'},
      {prompt:'“p + ao”合起来是什么？',options:['pao','pou','pai'],answer:'pao',hint:'把 p 和 ao 碰在一起快速读出来。'},
      {prompt:'“d + a”合起来是什么？',options:['da','de','di'],answer:'da',hint:'大人的“大”读作 dà。'},
      {prompt:'下面哪个是两拼音节？',options:['ma','hua','gua'],answer:'ma',hint:'hua 和 gua 中间都有介母 u，是三拼音节。'}
    ]
  },
  {
    id:'three-spelling', title:'三拼音节', subtitle:'声母、介母、韵母连起来，读得又快又顺。', cards:[
      {symbol:'g + u + a → gua',sound:'guā',example:'瓜',note:'“g”是声母，“u”是介母，“a”是韵母。'},
      {symbol:'x + i + ao → xiao',sound:'xiǎo',example:'小',note:'“x、i、ao”连起来读，不要把每部分分开拖长。'},
      {symbol:'h + u + a → hua',sound:'huā',example:'花',note:'“h、u、a”连起来读“huā”。'}
    ],
    quiz:[
      {prompt:'“g + u + a”合起来是什么？',options:['gua','ga','guo'],answer:'gua',hint:'三拼音节要把声母、介母、韵母连起来。'},
      {prompt:'三拼音节中间的“u”或“i”常叫作什么？',options:['介母','声调','声母'],answer:'介母',hint:'它在声母和韵母之间。'},
      {prompt:'“h + u + a”合起来是什么？',options:['hua','ha','hui'],answer:'hua',hint:'花朵的“花”是三拼音节。'},
      {prompt:'“x + i + ao”合起来是什么？',options:['xiao','xie','xin'],answer:'xiao',hint:'x 是声母，i 是介母，ao 是韵母。'},
      {prompt:'“j + i + a”合起来是什么？',options:['jia','ja','jie'],answer:'jia',hint:'家庭的“家”是三拼音节 jiā。'},
      {prompt:'“q + i + ao”合起来是什么？',options:['qiao','qie','qiu'],answer:'qiao',hint:'小桥的“桥”由 q、i、ao 连读。'},
      {prompt:'下面哪个是三拼音节？',options:['guo','ge','ma'],answer:'guo',hint:'中间有介母 u 或 i 的音节才是三拼。'}
    ]
  }
];

window.PINYIN_SPECIAL_TOPICS = [
  {
    id:'bdpq',
    title:'b / d / p / q 分分清',
    subtitle:'方向儿歌 + 易混字形快速辨析',
    icon:'🪞',
    cards:[
      {symbol:'b', sound:'bā', example:'八', note:'右下半圆 b-b-b（肚子朝右在下边）。'},
      {symbol:'d', sound:'dà', example:'大', note:'左下半圆 d-d-d（肚子朝左在下边）。'},
      {symbol:'p', sound:'pǎo', example:'跑', note:'右上半圆 p-p-p（气球朝右在上边）。'},
      {symbol:'q', sound:'qī', example:'七', note:'左上半圆 q-q-q（小旗朝左在上边）。'}
    ],
    quiz:[
      {prompt:'“右下半圆”是哪个声母？', options:['b','d','p','q'], answer:'b', hint:'伸出右手大拇指朝上，像不像 b？'},
      {prompt:'“左下半圆”是哪个声母？', options:['d','b','p','q'], answer:'d', hint:'半圆在左边而且在下面。'},
      {prompt:'“右上半圆”是哪个声母？', options:['p','b','d','q'], answer:'p', hint:'半圆在右边而且在上面，像小旗子。'},
      {prompt:'“左上半圆”是哪个声母？', options:['q','p','b','d'], answer:'q', hint:'像数字 9，圆圈在左上方。'},
      {prompt:'“bǎ（把）”开头的声母和“dà（大）”一样吗？', options:['不一样，b 朝右，d 朝左','一样，都是 d'], answer:'不一样，b 朝右，d 朝左', hint:'看一看半圆分别在竖线的哪一边。'},
      {prompt:'“píng（苹）”的声母是哪一个？', options:['p','q','b','d'], answer:'p', hint:'竖画往下走，半圆在右上方。'}
    ]
  },
  {
    id:'tone-mark',
    title:'标调歌小互动',
    subtitle:'有 a 不放过，没 a 找 o、e，i、u 并列标在后',
    icon:'🎼',
    cards:[
      {symbol:'有 a 找 a', sound:'hǎo', example:'好', note:'只要韵母里有 a，声调帽子一定戴在 a 上（如 hǎo、jiā、xiǎo）。'},
      {symbol:'没 a 找 o、e', sound:'guǒ', example:'果', note:'没有 a 就看有没有 o 或 e，有就标在 o 或 e 上（如 guǒ、xiě）。'},
      {symbol:'i、u 并列标在后', sound:'liù', example:'六', note:'i 和 u 排在一起时，谁在后面标在谁头上：iu 标在 u 上，ui 标在 i 上。'},
      {symbol:'i 上标调去小点', sound:'yī', example:'一', note:'给小 i 戴声调帽子时，要把原来的小圆点去掉（如 yī、qí、nǐ）。'}
    ],
    quiz:[
      {prompt:'给“hao（好）”标三声，声调应该标在哪个字母上？', options:['a（hǎo）','o（haǒ）','h（ȟao）'], answer:'a（hǎo）', hint:'标调歌第一句：有 a 不放过！'},
      {prompt:'给“guo（果）”标三声，声调标在哪里？', options:['o（guǒ）','u（gǔo）','g（ǧuo）'], answer:'o（guǒ）', hint:'没 a 找 o、e，所以标在 o 上。'},
      {prompt:'给“liu（六）”标四声，应该标在哪个字母上？', options:['u（liù）','i（lìu）','l（l̀iu）'], answer:'u（liù）', hint:'i、u 并列标在后，u 在后面。'},
      {prompt:'给“hui（回）”标二声，应该标在哪个字母上？', options:['i（huí）','u（húi）','h（h́ui）'], answer:'i（huí）', hint:'i、u 并列标在后，i 在后面（记得去小点）。'},
      {prompt:'给“xie（写）”标三声，应该标在哪里？', options:['e（xiě）','i（xǐe）','x（x̌ie）'], answer:'e（xiě）', hint:'没有 a 和 o，就找 e！'},
      {prompt:'下面哪个声调标法是正确的？', options:['nǐ（去掉 i 上的点）','nǐ̇（保留点再加调）'], answer:'nǐ（去掉 i 上的点）', hint:'i 上标调要去点哦。'}
    ]
  }
];

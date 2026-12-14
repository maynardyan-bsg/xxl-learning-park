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
      {prompt:'“shū（书）”的声母是什么？',options:['s','sh','ch'],answer:'sh',hint:'注意这是翘舌音，舌尖要向上翘。'}
    ]
  },
  {
    id:'finals', title:'韵母', subtitle:'韵母在音节里和声母相拼，也可以单独成音节。', cards:[
      {symbol:'a',sound:'ā',example:'阿',note:'单韵母，嘴巴自然张开。'},
      {symbol:'o',sound:'ō',example:'',note:'单韵母，嘴唇拢圆。'},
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
      {prompt:'“月 yuè”的韵母是什么？',options:['üe','ie','ui'],answer:'üe',hint:'“月”的音节里，声母后面是带两点的韵母。'}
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
      {prompt:'“mā（妈）”是第几声？',options:['一声','二声','三声','四声'],answer:'一声',hint:'一声平平的，声音保持平稳。'}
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
      {prompt:'下面哪个是整体认读音节？',options:['yue','nü','qia'],answer:'yue',hint:'“月 yuè”的拼音要整体认读。'}
    ]
  },
  {
    id:'two-spelling', title:'两拼音节', subtitle:'声母和韵母碰在一起，合成一个音节。', cards:[
      {symbol:'b + a → ba',sound:'bā',example:'八',note:'声母“b”轻短，韵母“a”读清楚，连起来读“bā”。'},
      {symbol:'m + ao → mao',sound:'māo',example:'猫',note:'声母“m”和韵母“ao”连起来读“māo”。'},
      {symbol:'x + iao → xiao',sound:'xiǎo',example:'小',note:'声母“x”和韵母“iao”连起来读“xiǎo”。'}
    ],
    quiz:[
      {prompt:'“m + ao”合起来是什么？',options:['mao','mou','mei'],answer:'mao',hint:'把声母“m”和韵母“ao”连起来。'},
      {prompt:'两拼音节由哪两部分组成？',options:['声母 + 韵母','声母 + 介母 + 韵母','两个声母'],answer:'声母 + 韵母',hint:'两拼只有前后两部分。'}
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
      {prompt:'三拼音节中间的“u”或“i”常叫作什么？',options:['介母','声调','声母'],answer:'介母',hint:'它在声母和韵母之间。'}
    ]
  }
];

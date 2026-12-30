/* 零基础英语启蒙路线：先听、再认、后读。所有内容按儿童生活场景组织。 */
window.ENGLISH_COURSE = (() => {
  const stages = [
    {
      id:'letters', title:'第一阶段 · 字母与发音', weeks:'第 1–2 周', icon:'🔤',
      goal:'听字母名和自然发音、认大小写，不要求默写',
      detail:'每天认识 4–6 个字母：先听字母名与自然发音提示，再跟读例词，最后玩大小写配对。'
    },
    {
      id:'words', title:'第二阶段 · 看图听词', weeks:'第 3–5 周', icon:'🖼️',
      goal:'听懂近 100 个生活高频词，看图能选出来',
      detail:'按颜色数字、动物、食物、家庭身体、天气自然和常见动作 6 大主题听词选图，不解释语法。'
    },
    {
      id:'talk', title:'第三阶段 · 认词与短句', weeks:'第 6–8 周', icon:'💬',
      goal:'看图认单词，在生活情境里听懂并回应短句',
      detail:'每次只学一个功能句，如问候、道谢、介绍自己和表达喜好。'
    },
    {
      id:'phonics', title:'第四阶段 · 拼读与迷你绘本', weeks:'第 9–12 周', icon:'📚',
      goal:'听音拼读简单 CVC 词族，听懂短句并读完英文小绘本',
      detail:'先练短元音 a/e/i/o/u 词族，再把单词放进极短句和 5 页英文小绘本，建立阅读信心。'
    }
  ];

  const alphabet = [
    {L:'A', l:'a', word:'apple', zh:'苹果', emoji:'🍎', sound:'/æ/', soundTip:'短音 /æ/，嘴巴张大，像 apple 的开头音'},
    {L:'B', l:'b', word:'book', zh:'书', emoji:'📖', sound:'/b/', soundTip:'双唇轻闭弹开 /b/，像 book 的开头音'},
    {L:'C', l:'c', word:'cat', zh:'猫', emoji:'🐱', sound:'/k/', soundTip:'清辅音 /k/，轻短送气，像 cat 的开头音'},
    {L:'D', l:'d', word:'dog', zh:'狗', emoji:'🐶', sound:'/d/', soundTip:'舌尖轻弹 /d/，像 dog 的开头音'},
    {L:'E', l:'e', word:'egg', zh:'鸡蛋', emoji:'🥚', sound:'/e/', soundTip:'短音 /e/，嘴角微展，像 egg 的开头音'},
    {L:'F', l:'f', word:'fish', zh:'鱼', emoji:'🐟', sound:'/f/', soundTip:'上齿轻碰下唇吹气 /f/，像 fish 的开头音'},
    {L:'G', l:'g', word:'grapes', zh:'葡萄', emoji:'🍇', sound:'/g/', soundTip:'舌根轻弹 /g/，像 grapes 的开头音'},
    {L:'H', l:'h', word:'hat', zh:'帽子', emoji:'🎩', sound:'/h/', soundTip:'轻轻哈一口气 /h/，像 hat 的开头音'},
    {L:'I', l:'i', word:'ice cream', zh:'冰淇淋', emoji:'🍦', sound:'/ɪ/', soundTip:'拼读中常发短音 /ɪ/（如 pig），字母名像 ice 的开头音'},
    {L:'J', l:'j', word:'juice', zh:'果汁', emoji:'🧃', sound:'/dʒ/', soundTip:'舌尖轻翘发 /dʒ/，像 juice 的开头音'},
    {L:'K', l:'k', word:'kite', zh:'风筝', emoji:'🪁', sound:'/k/', soundTip:'清脆送气 /k/，像 kite 的开头音'},
    {L:'L', l:'l', word:'lion', zh:'狮子', emoji:'🦁', sound:'/l/', soundTip:'舌尖顶上齿龈 /l/，像 lion 的开头音'},
    {L:'M', l:'m', word:'milk', zh:'牛奶', emoji:'🥛', sound:'/m/', soundTip:'双唇闭合鼻音 /m/，像 milk 的开头音'},
    {L:'N', l:'n', word:'nose', zh:'鼻子', emoji:'👃', sound:'/n/', soundTip:'舌尖抵上齿龈鼻音 /n/，像 nose 的开头音'},
    {L:'O', l:'o', word:'orange', zh:'橙子', emoji:'🍊', sound:'/ɒ/', soundTip:'嘴巴拢圆短音 /ɒ/，像 orange、dog 中的 o'},
    {L:'P', l:'p', word:'panda', zh:'熊猫', emoji:'🐼', sound:'/p/', soundTip:'双唇轻闭送气 /p/，像 panda 的开头音'},
    {L:'Q', l:'q', word:'queen', zh:'王后', emoji:'👑', sound:'/kw/', soundTip:'常与 u 结伴发 /kw/，像 queen 的开头音'},
    {L:'R', l:'r', word:'rabbit', zh:'兔子', emoji:'🐰', sound:'/r/', soundTip:'舌尖微卷不碰上颚 /r/，像 rabbit 的开头音'},
    {L:'S', l:'s', word:'sun', zh:'太阳', emoji:'☀️', sound:'/s/', soundTip:'像小蛇吐气 /s/，像 sun 的开头音'},
    {L:'T', l:'t', word:'tree', zh:'树', emoji:'🌳', sound:'/t/', soundTip:'舌尖轻弹送气 /t/，像 tree 的开头音'},
    {L:'U', l:'u', word:'umbrella', zh:'雨伞', emoji:'☂️', sound:'/ʌ/', soundTip:'自然张口短音 /ʌ/，像 umbrella、sun 中的 u'},
    {L:'V', l:'v', word:'violin', zh:'小提琴', emoji:'🎻', sound:'/v/', soundTip:'上齿轻咬下唇振动 /v/，像 violin 的开头音'},
    {L:'W', l:'w', word:'water', zh:'水', emoji:'💧', sound:'/w/', soundTip:'嘴唇收圆滑出 /w/，像 water 的开头音'},
    {L:'X', l:'x', word:'fox', zh:'狐狸', emoji:'🦊', sound:'/ks/', soundTip:'注意：x 在 fox 的词尾，发 /ks/ 的声音'},
    {L:'Y', l:'y', word:'yellow', zh:'黄色', emoji:'🟡', sound:'/j/', soundTip:'在词首常发 /j/，像 yellow 的开头音'},
    {L:'Z', l:'z', word:'zebra', zh:'斑马', emoji:'🦓', sound:'/z/', soundTip:'像小蜜蜂嗡嗡振动 /z/，像 zebra 的开头音'}
  ];

  const wordThemes = [
    {id:'basics', name:'颜色与数字', icon:'🌈', words:[
      {en:'red', zh:'红色', emoji:'🔴'}, {en:'blue', zh:'蓝色', emoji:'🔵'},
      {en:'yellow', zh:'黄色', emoji:'🟡'}, {en:'green', zh:'绿色', emoji:'🟢'},
      {en:'pink', zh:'粉色', emoji:'🌺'}, {en:'black', zh:'黑色', emoji:'⚫'},
      {en:'white', zh:'白色', emoji:'⚪'}, {en:'purple', zh:'紫色', emoji:'🟣'},
      {en:'one', zh:'一', emoji:'1️⃣'}, {en:'two', zh:'二', emoji:'2️⃣'},
      {en:'three', zh:'三', emoji:'3️⃣'}, {en:'four', zh:'四', emoji:'4️⃣'},
      {en:'five', zh:'五', emoji:'5️⃣'}, {en:'six', zh:'六', emoji:'6️⃣'},
      {en:'seven', zh:'七', emoji:'7️⃣'}, {en:'eight', zh:'八', emoji:'8️⃣'},
      {en:'nine', zh:'九', emoji:'9️⃣'}, {en:'ten', zh:'十', emoji:'🔟'}
    ]},
    {id:'animals', name:'动物朋友', icon:'🐾', words:[
      {en:'cat', zh:'猫', emoji:'🐱'}, {en:'dog', zh:'狗', emoji:'🐶'},
      {en:'bird', zh:'鸟', emoji:'🐦'}, {en:'fish', zh:'鱼', emoji:'🐟'},
      {en:'duck', zh:'鸭子', emoji:'🦆'}, {en:'rabbit', zh:'兔子', emoji:'🐰'},
      {en:'panda', zh:'熊猫', emoji:'🐼'}, {en:'monkey', zh:'猴子', emoji:'🐵'},
      {en:'tiger', zh:'老虎', emoji:'🐯'}, {en:'elephant', zh:'大象', emoji:'🐘'},
      {en:'lion', zh:'狮子', emoji:'🦁'}, {en:'frog', zh:'青蛙', emoji:'🐸'},
      {en:'bee', zh:'蜜蜂', emoji:'🐝'}, {en:'butterfly', zh:'蝴蝶', emoji:'🦋'},
      {en:'pig', zh:'猪', emoji:'🐷'}, {en:'horse', zh:'马', emoji:'🐴'}
    ]},
    {id:'daily', name:'食物与身边物品', icon:'🏠', words:[
      {en:'apple', zh:'苹果', emoji:'🍎'}, {en:'banana', zh:'香蕉', emoji:'🍌'},
      {en:'orange', zh:'橙子', emoji:'🍊'}, {en:'pear', zh:'梨', emoji:'🍐'},
      {en:'milk', zh:'牛奶', emoji:'🥛'}, {en:'egg', zh:'鸡蛋', emoji:'🥚'},
      {en:'bread', zh:'面包', emoji:'🍞'}, {en:'cake', zh:'蛋糕', emoji:'🎂'},
      {en:'water', zh:'水', emoji:'💧'}, {en:'rice', zh:'米饭', emoji:'🍚'},
      {en:'book', zh:'书', emoji:'📖'}, {en:'pen', zh:'钢笔', emoji:'🖊️'},
      {en:'bag', zh:'书包', emoji:'🎒'}, {en:'chair', zh:'椅子', emoji:'🪑'},
      {en:'ball', zh:'球', emoji:'⚽'}, {en:'car', zh:'小汽车', emoji:'🚗'}
    ]},
    {id:'family', name:'家庭与身体', icon:'👨‍👩‍👧', words:[
      {en:'mom', zh:'妈妈', emoji:'👩'}, {en:'dad', zh:'爸爸', emoji:'👨'},
      {en:'baby', zh:'宝宝', emoji:'👶'}, {en:'boy', zh:'男孩', emoji:'👦'},
      {en:'girl', zh:'女孩', emoji:'👧'}, {en:'hand', zh:'手', emoji:'✋'},
      {en:'eye', zh:'眼睛', emoji:'👁️'}, {en:'ear', zh:'耳朵', emoji:'👂'},
      {en:'nose', zh:'鼻子', emoji:'👃'}, {en:'mouth', zh:'嘴巴', emoji:'👄'},
      {en:'foot', zh:'脚', emoji:'🦶'}, {en:'head', zh:'头', emoji:'🧑'},
      {en:'tooth', zh:'牙齿', emoji:'🦷'}, {en:'leg', zh:'腿', emoji:'🦵'},
      {en:'arm', zh:'手臂', emoji:'💪'}, {en:'heart', zh:'爱心', emoji:'❤️'}
    ]},
    {id:'nature', name:'天气与自然', icon:'🌤️', words:[
      {en:'sun', zh:'太阳', emoji:'☀️'}, {en:'moon', zh:'月亮', emoji:'🌙'},
      {en:'star', zh:'星星', emoji:'⭐'}, {en:'cloud', zh:'云朵', emoji:'☁️'},
      {en:'rain', zh:'雨', emoji:'🌧️'}, {en:'snow', zh:'雪', emoji:'❄️'},
      {en:'wind', zh:'风', emoji:'💨'}, {en:'rainbow', zh:'彩虹', emoji:'🌈'},
      {en:'tree', zh:'大树', emoji:'🌳'}, {en:'flower', zh:'花朵', emoji:'🌸'},
      {en:'grass', zh:'小草', emoji:'🌱'}, {en:'mountain', zh:'高山', emoji:'⛰️'},
      {en:'river', zh:'小河', emoji:'🏞️'}, {en:'fire', zh:'火', emoji:'🔥'},
      {en:'leaf', zh:'树叶', emoji:'🍃'}, {en:'sky', zh:'夜空', emoji:'🌌'}
    ]},
    {id:'actions', name:'常见动作', icon:'🏃', words:[
      {en:'run', zh:'跑', emoji:'🏃'}, {en:'jump', zh:'跳', emoji:'🤸'},
      {en:'swim', zh:'游泳', emoji:'🏊'}, {en:'walk', zh:'走路', emoji:'🚶'},
      {en:'sleep', zh:'睡觉', emoji:'😴'}, {en:'eat', zh:'吃', emoji:'🍽️'},
      {en:'drink', zh:'喝', emoji:'🥤'}, {en:'read', zh:'阅读', emoji:'📚'},
      {en:'write', zh:'写字', emoji:'✍️'}, {en:'sing', zh:'唱歌', emoji:'🎤'},
      {en:'dance', zh:'跳舞', emoji:'💃'}, {en:'draw', zh:'画画', emoji:'🎨'},
      {en:'play', zh:'玩耍', emoji:'🪀'}, {en:'wash', zh:'洗手', emoji:'🧼'},
      {en:'clap', zh:'拍手', emoji:'👏'}, {en:'smile', zh:'微笑', emoji:'😄'}
    ]}
  ];

  const situations = [
    {emoji:'🌞', zh:'早上见到老师，应该说什么？', audio:'Good morning!', answer:'Good morning!', options:['Good morning!','Good night!','Thank you!']},
    {emoji:'👋', zh:'别人对你说 Hello，你可以回答什么？', audio:'Hello!', answer:'Hello!', options:['Hello!','Goodbye!','Sorry!']},
    {emoji:'🎁', zh:'别人送给你礼物，要说什么？', audio:'Thank you!', answer:'Thank you!', options:['Thank you!','Good night!','Hello!']},
    {emoji:'🙇', zh:'不小心碰到别人，要说什么？', audio:'I am sorry.', answer:'I am sorry.', options:['I am sorry.','Good morning!','Thank you!']},
    {emoji:'👋', zh:'放学和朋友告别，可以说什么？', audio:'Goodbye!', answer:'Goodbye!', options:['Goodbye!','Good morning!','Thank you!']},
    {emoji:'🧒', zh:'别人问 What is your name? 可以怎么回答？', audio:'What is your name?', answer:'My name is Mimi.', options:['My name is Mimi.','I am six.','I am fine.']},
    {emoji:'🎂', zh:'别人问 How old are you? 六岁的你可以怎么回答？', audio:'How old are you?', answer:'I am six.', options:['I am six.','I am fine.','My name is Mimi.']},
    {emoji:'😊', zh:'别人问 How are you? 你很开心，可以怎么回答？', audio:'How are you?', answer:'I am happy.', options:['I am happy.','I am six.','Goodbye!']},
    {emoji:'🍎', zh:'想说“我喜欢苹果”，应选哪一句？', audio:'I like apples.', answer:'I like apples.', options:['I like apples.','This is a cat.','I have a bag.']},
    {emoji:'🐱', zh:'想说“这是一只猫”，应选哪一句？', audio:'This is a cat.', answer:'This is a cat.', options:['This is a cat.','I like apples.','I have a bag.']},
    {emoji:'🎒', zh:'想说“我有一个书包”，应选哪一句？', audio:'I have a bag.', answer:'I have a bag.', options:['I have a bag.','This is a cat.','I am happy.']},
    {emoji:'🎨', zh:'想问“它是什么颜色？”，应选哪一句？', audio:'What color is it?', answer:'What color is it?', options:['What color is it?','What is your name?','How old are you?']},
    {emoji:'❓', zh:'想问“这是什么？”，应选哪一句？', audio:'What is this?', answer:'What is this?', options:['What is this?','How are you?','Goodbye!']},
    {emoji:'🪑', zh:'想说“请坐下”，应选哪一句？', audio:'Please sit down.', answer:'Please sit down.', options:['Please sit down.','Please stand up.','Clap your hands.']},
    {emoji:'👏', zh:'想说“拍拍手”，应选哪一句？', audio:'Clap your hands.', answer:'Clap your hands.', options:['Clap your hands.','Please sit down.','Wash your hands.']},
    {emoji:'🙌', zh:'别人说 Happy birthday! 你可以怎么回答？', audio:'Happy birthday!', answer:'Thank you!', options:['Thank you!','I am six.','Good night!']}
  ];

  const wordFamilies = [
    {id:'-at', vowel:'a', sound:'/æt/', words:['cat','hat','mat','fat'], tip:'短元音 a 发 /æ/，和 t 拼成 -at 词族'},
    {id:'-an', vowel:'a', sound:'/æn/', words:['fan','man','pan'], tip:'短元音 a 发 /æ/，和 n 拼成 -an 词族'},
    {id:'-ig', vowel:'i', sound:'/ɪg/', words:['pig','big','dig'], tip:'短元音 i 发 /ɪ/，和 g 拼成 -ig 词族'},
    {id:'-og', vowel:'o', sound:'/ɒg/', words:['dog','log','jog'], tip:'短元音 o 发 /ɒ/，和 g 拼成 -og 词族'},
    {id:'-un', vowel:'u', sound:'/ʌn/', words:['sun','run','bun'], tip:'短元音 u 发 /ʌ/，和 n 拼成 -un 词族'}
  ];

  const phonics = [
    {w:'cat', zh:'猫', e:'🐱', family:'-at'}, {w:'hat', zh:'帽子', e:'🎩', family:'-at'}, {w:'bag', zh:'书包', e:'🎒', family:'-ag'},
    {w:'map', zh:'地图', e:'🗺️', family:'-ap'}, {w:'fan', zh:'扇子', e:'🪭', family:'-an'}, {w:'man', zh:'男士', e:'👨', family:'-an'},
    {w:'pan', zh:'平底锅', e:'🍳', family:'-an'}, {w:'bed', zh:'床', e:'🛏️', family:'-ed'},
    {w:'hen', zh:'母鸡', e:'🐔', family:'-en'}, {w:'pen', zh:'笔', e:'🖊️', family:'-en'}, {w:'ten', zh:'十', e:'🔟', family:'-en'},
    {w:'red', zh:'红色', e:'🔴', family:'-ed'}, {w:'pig', zh:'猪', e:'🐷', family:'-ig'}, {w:'big', zh:'大的', e:'🐘', family:'-ig'},
    {w:'dig', zh:'挖土', e:'⛏️', family:'-ig'}, {w:'six', zh:'六', e:'6️⃣', family:'-ix'},
    {w:'net', zh:'网', e:'🕸️', family:'-et'}, {w:'leg', zh:'腿', e:'🦵', family:'-eg'}, {w:'sit', zh:'坐', e:'🪑', family:'-it'},
    {w:'dog', zh:'狗', e:'🐶', family:'-og'}, {w:'log', zh:'木头', e:'🪵', family:'-og'}, {w:'box', zh:'盒子', e:'📦', family:'-ox'},
    {w:'fox', zh:'狐狸', e:'🦊', family:'-ox'}, {w:'sun', zh:'太阳', e:'☀️', family:'-un'}, {w:'cup', zh:'杯子', e:'☕', family:'-up'},
    {w:'bus', zh:'公交车', e:'🚌', family:'-us'}, {w:'bug', zh:'小虫', e:'🐛', family:'-ug'}, {w:'run', zh:'跑', e:'🏃', family:'-un'},
    {w:'bun', zh:'小圆面包', e:'🥯', family:'-un'}, {w:'mud', zh:'泥巴', e:'🟤', family:'-ud'}
  ];

  const reading = [
    {s:'I see a cat.', zh:'我看见一只猫。', ok:{e:'🐱',zh:'猫'}, wrong:[{e:'🐶',zh:'狗'},{e:'🐟',zh:'鱼'}]},
    {s:'I like apples.', zh:'我喜欢苹果。', ok:{e:'🍎',zh:'苹果'}, wrong:[{e:'🍌',zh:'香蕉'},{e:'🍇',zh:'葡萄'}]},
    {s:'It is red.', zh:'它是红色的。', ok:{e:'🔴',zh:'红色'}, wrong:[{e:'🔵',zh:'蓝色'},{e:'🟡',zh:'黄色'}]},
    {s:'I have three books.', zh:'我有三本书。', ok:{e:'📚📚📚',zh:'三本书'}, wrong:[{e:'📖',zh:'一本书'},{e:'✏️✏️✏️',zh:'三支笔'}]},
    {s:'This is my dog.', zh:'这是我的小狗。', ok:{e:'🐶',zh:'狗'}, wrong:[{e:'🐱',zh:'猫'},{e:'🐰',zh:'兔子'}]},
    {s:'I can jump.', zh:'我会跳。', ok:{e:'🤸',zh:'跳'}, wrong:[{e:'🚴',zh:'骑车'},{e:'🏊',zh:'游泳'}]},
    {s:'I drink milk.', zh:'我喝牛奶。', ok:{e:'🥛',zh:'牛奶'}, wrong:[{e:'🍞',zh:'面包'},{e:'🍚',zh:'米饭'}]},
    {s:'The sun is yellow.', zh:'太阳是黄色的。', ok:{e:'☀️',zh:'太阳'}, wrong:[{e:'🌙',zh:'月亮'},{e:'⭐',zh:'星星'}]},
    {s:'I go to school by bus.', zh:'我坐公交车去学校。', ok:{e:'🚌',zh:'公交车'}, wrong:[{e:'🚗',zh:'汽车'},{e:'🚲',zh:'自行车'}]},
    {s:'I wash my hands.', zh:'我洗手。', ok:{e:'🧼',zh:'香皂洗手'}, wrong:[{e:'🪥',zh:'牙刷'},{e:'🍽️',zh:'餐具'}]},
    {s:'It is raining.', zh:'正在下雨。', ok:{e:'🌧️',zh:'下雨'}, wrong:[{e:'☀️',zh:'晴天'},{e:'❄️',zh:'下雪'}]},
    {s:'Happy birthday!', zh:'生日快乐！', ok:{e:'🎂',zh:'生日蛋糕'}, wrong:[{e:'🍞',zh:'面包'},{e:'🍚',zh:'米饭'}]}
  ];

  const miniBooks = [
    {
      id:'fat-cat', title:'A Fat Cat', zhTitle:'胖胖的小猫', cover:'🐱',
      focus:'短元音 a · -at 词族',
      parentTip:'读的时候请孩子找找每页里以 -at 结尾的单词（cat、fat、hat、mat、sat），感受押韵节奏。',
      questions:[
        {prompt:'What color is the cat\'s hat?（小猫的帽子是什么颜色？）', options:['Red · 红色','Blue · 蓝色','Green · 绿色'], answer:0, hint:'回头看看第 3 页：a red hat。'},
        {prompt:'Where did the cat sit?（小猫坐在哪里？）', options:['On a mat · 垫子上','In a box · 盒子里','On a bus · 公交车上'], answer:0, hint:'看看第 4 页：sat on a mat。'}
      ],
      sequence:[0,2,4],
      pages:[
        {e:'🐱', en:'I see a cat.', zh:'我看见一只猫。'},
        {e:'🐈', en:'The cat is fat.', zh:'这只猫胖胖的。'},
        {e:'🎩🐱', en:'The cat has a red hat.', zh:'小猫有一顶红帽子。'},
        {e:'🧶🐱', en:'The cat sat on a mat.', zh:'小猫坐在垫子上。'},
        {e:'🐱😊', en:'Good cat! Happy cat!', zh:'乖小猫！开心的小猫！'}
      ],
      glossary:{
        i:'我', see:'看见', a:'一（只/个）', cat:'猫', the:'这/那', is:'是', fat:'胖的',
        has:'有', red:'红色的', hat:'帽子', sat:'坐（过去式）', on:'在……上面', mat:'垫子',
        good:'好的、乖的', happy:'开心的'
      }
    },
    {
      id:'red-bus', title:'The Red Bus', zhTitle:'红色公交车', cover:'🚌',
      focus:'短元音 e / u · 生活出行',
      parentTip:'一边听读，一边请孩子指出公交车、太阳和奔跑的小朋友，熟悉 red、bus、sun、run。',
      questions:[
        {prompt:'What color is the bus?（公交车是什么颜色？）', options:['Red · 红色','Yellow · 黄色','Black · 黑色'], answer:0, hint:'看看第 2 页：a red bus。'},
        {prompt:'How many kids sit on the bus?（几个小朋友坐在车上？）', options:['Ten · 十个','Six · 六个','Two · 两个'], answer:0, hint:'看看第 4 页：Ten kids。'}
      ],
      sequence:[0,1,3],
      pages:[
        {e:'☀️', en:'The sun is up.', zh:'太阳升起来了。'},
        {e:'🚌', en:'I see a red bus.', zh:'我看见一辆红色公交车。'},
        {e:'🏃🎒', en:'I run to the bus.', zh:'我跑向公交车。'},
        {e:'👧👦🚌', en:'Ten kids sit on the bus.', zh:'十个小朋友坐在公交车上。'},
        {e:'🚌🎉', en:'The bus is fun!', zh:'坐公交车真有趣！'}
      ],
      glossary:{
        the:'这/那', sun:'太阳', is:'是', up:'向上、升起', i:'我', see:'看见', a:'一（辆/个）',
        red:'红色的', bus:'公交车', run:'跑', to:'向、去', ten:'十', kids:'小朋友们',
        sit:'坐', on:'在……上', fun:'有趣的'
      }
    },
    {
      id:'big-pig', title:'A Big Pig', zhTitle:'大大的小猪', cover:'🐷',
      focus:'短元音 i · -ig 词族',
      parentTip:'让孩子先听整句，再点一点 pig、big、dig、mud 这些三字母词，试试自己拼读出来。',
      questions:[
        {prompt:'What does the pig like?（小猪喜欢什么？）', options:['Mud · 泥巴','Milk · 牛奶','Apples · 苹果'], answer:0, hint:'看看第 2 页：likes mud。'},
        {prompt:'How many bugs does the pig see?（它看见几只小虫？）', options:['Six · 六只','Three · 三只','Ten · 十只'], answer:0, hint:'看看第 4 页：six bugs。'}
      ],
      sequence:[0,2,4],
      pages:[
        {e:'🐷', en:'This is a big pig.', zh:'这是一只大猪。'},
        {e:'🐷🟤', en:'The pig likes mud.', zh:'小猪喜欢泥巴。'},
        {e:'⛏️🐷', en:'The pig can dig and dig.', zh:'小猪会不停地挖土。'},
        {e:'🐞🐞🐞', en:'It sees six bugs.', zh:'它看见六只小虫。'},
        {e:'🐷🛁', en:'Wash the big pig!', zh:'给大猪洗洗澡吧！'}
      ],
      glossary:{
        this:'这', is:'是', a:'一（只）', big:'大的', pig:'猪', the:'这/那', likes:'喜欢',
        mud:'泥巴', can:'会、能', dig:'挖土', and:'和、并且', it:'它', sees:'看见',
        six:'六', bugs:'小虫子们', wash:'洗'
      }
    },
    {
      id:'pet-dog', title:'My Pet Dog', zhTitle:'我的小宠物狗', cover:'🐶',
      focus:'短元音 o · -og / -ox 词族',
      parentTip:'可以和孩子用动作演一演 hop（单脚跳）和 run（跑），把动词和身体动作连起来记忆。',
      questions:[
        {prompt:'Where is the fox?（狐狸在哪里？）', options:['In a box · 盒子里','On a log · 木头上','In a park · 公园里'], answer:0, hint:'看看第 3 页：A fox is in a box。'},
        {prompt:'What can my dog do?（我的小狗会做什么？）', options:['Hop on a log · 跳上木头','Read a book · 看书','Sing a song · 唱歌'], answer:0, hint:'看看第 2 页：hop on a log。'}
      ],
      sequence:[0,1,2],
      pages:[
        {e:'🐶', en:'This is my dog.', zh:'这是我的小狗。'},
        {e:'🪵🐶', en:'My dog can hop on a log.', zh:'我的小狗能跳上木头。'},
        {e:'📦🦊', en:'A fox is in a box.', zh:'一只狐狸在盒子里。'},
        {e:'🐶🏃', en:'Run, dog, run!', zh:'跑呀，小狗，快跑！'},
        {e:'🐶❤️', en:'I love my pet dog.', zh:'我爱我的宠物狗。'}
      ],
      glossary:{
        this:'这', is:'是', my:'我的', dog:'狗', can:'会、能', hop:'跳、蹦跳', on:'在……上',
        a:'一（只/个）', log:'木头、原木', fox:'狐狸', in:'在……里面', box:'盒子',
        run:'跑', i:'我', love:'爱', pet:'宠物'
      }
    },
    {
      id:'fun-picnic', title:'A Fun Picnic', zhTitle:'开心的野餐', cover:'🧺',
      focus:'高频句型 I have / I like 复习',
      parentTip:'读完后可以指着家里的牛奶、苹果或水杯，和孩子轮流用 I have... 和 I like... 造句。',
      questions:[
        {prompt:'Where do we go?（我们去哪里？）', options:['The park · 公园','The school · 学校','The shop · 商店'], answer:0, hint:'看看第 1 页：go to the park。'},
        {prompt:'What do I drink?（我喝了什么？）', options:['Milk · 牛奶','Water · 水','Juice · 果汁'], answer:0, hint:'看看第 3 页：I drink milk。'}
      ],
      sequence:[0,2,4],
      pages:[
        {e:'🌳🧺', en:'We go to the park.', zh:'我们去公园。'},
        {e:'🥯☕', en:'I have a bun and a cup.', zh:'我有一个小面包和一个杯子。'},
        {e:'🥛🍎', en:'I drink milk and eat an apple.', zh:'我喝牛奶，吃一个苹果。'},
        {e:'🐦🌸', en:'Birds sing in the green tree.', zh:'小鸟在绿树上唱歌。'},
        {e:'😄☀️', en:'We are very happy!', zh:'我们非常开心！'}
      ],
      glossary:{
        we:'我们', go:'去', to:'到、向', the:'这/那', park:'公园', i:'我', have:'有',
        a:'一（个）', bun:'小圆面包', and:'和', cup:'杯子', drink:'喝', milk:'牛奶',
        eat:'吃', an:'一（个）', apple:'苹果', birds:'小鸟们', sing:'唱歌', in:'在……里',
        green:'绿色的', tree:'树', are:'是', very:'非常', happy:'开心的'
      }
    }
  ];

  const dailyRoutine = [
    {step:'1', title:'听一听', detail:'先点喇叭听英语，不急着看中文。'},
    {step:'2', title:'指一指', detail:'听到单词就指出图片，听到句子就选出画面。'},
    {step:'3', title:'跟一跟', detail:'答对后听标准发音，再大声跟读两遍。'},
    {step:'4', title:'用一用', detail:'在生活中遇到 hello、milk、cat 等词时，和孩子说一遍。'}
  ];

  const phrases = {
    'Good morning!':'早上好！', 'Good night!':'晚安！', 'Goodbye!':'再见！',
    'Hello!':'你好！', 'Sorry!':'对不起！', 'Thank you!':'谢谢你！',
    'I am sorry.':'对不起。', 'My name is Mimi.':'我叫咪咪。', 'I am six.':'我六岁。',
    'I am fine.':'我很好。', 'I am happy.':'我很开心。', 'I like apples.':'我喜欢苹果。',
    'This is a cat.':'这是一只猫。', 'I have a bag.':'我有一个书包。', 'What color is it?':'它是什么颜色？',
    'What is your name?':'你叫什么名字？', 'How old are you?':'你几岁？', 'How are you?':'你好吗？',
    'What is this?':'这是什么？', 'Please sit down.':'请坐下。', 'Please stand up.':'请起立。',
    'Clap your hands.':'拍拍手。', 'Wash your hands.':'洗手。', 'Happy birthday!':'生日快乐！'
  };
  const allWords = wordThemes.flatMap(theme => theme.words.map(word => ({...word, theme:theme.id})));
  return {stages, alphabet, wordThemes, allWords, situations, phrases, wordFamilies, phonics, reading, miniBooks, dailyRoutine};
})();

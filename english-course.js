/* 零基础英语启蒙路线：先听、再认、后读。所有内容按儿童生活场景组织。 */
window.ENGLISH_COURSE = (() => {
  const stages = [
    {
      id:'letters', title:'第一阶段 · 字母启蒙', weeks:'第 1–2 周', icon:'🔤',
      goal:'听字母名、认大小写，不要求默写',
      detail:'每天认识 4–6 个字母：先听字母名，再跟读例词，最后玩大小写配对。'
    },
    {
      id:'words', title:'第二阶段 · 看图听词', weeks:'第 3–5 周', icon:'🖼️',
      goal:'听懂 40 多个生活高频词，看图能选出来',
      detail:'先听英语指图片，再跟着读。不解释语法，不要求抄写单词。'
    },
    {
      id:'talk', title:'第三阶段 · 认词与短句', weeks:'第 6–8 周', icon:'💬',
      goal:'看图认单词，在生活情境里听懂并回应短句',
      detail:'每次只学一个功能句，如问候、道谢、介绍名字和表达喜好。'
    },
    {
      id:'phonics', title:'第四阶段 · 拼读与阅读', weeks:'第 9–12 周', icon:'📚',
      goal:'听音拼读简单 CVC 单词，听懂短句并选图',
      detail:'先练短元音 a/e/i/o/u，再把单词放进极短句，建立“听懂—认词—朗读”的连接。'
    }
  ];

  const alphabet = [
    {L:'A', l:'a', word:'apple', zh:'苹果', emoji:'🍎'},
    {L:'B', l:'b', word:'book', zh:'书', emoji:'📖'},
    {L:'C', l:'c', word:'cat', zh:'猫', emoji:'🐱'},
    {L:'D', l:'d', word:'dog', zh:'狗', emoji:'🐶'},
    {L:'E', l:'e', word:'egg', zh:'鸡蛋', emoji:'🥚'},
    {L:'F', l:'f', word:'fish', zh:'鱼', emoji:'🐟'},
    {L:'G', l:'g', word:'grapes', zh:'葡萄', emoji:'🍇'},
    {L:'H', l:'h', word:'hat', zh:'帽子', emoji:'🎩'},
    {L:'I', l:'i', word:'ice cream', zh:'冰淇淋', emoji:'🍦'},
    {L:'J', l:'j', word:'juice', zh:'果汁', emoji:'🧃'},
    {L:'K', l:'k', word:'kite', zh:'风筝', emoji:'🪁'},
    {L:'L', l:'l', word:'lion', zh:'狮子', emoji:'🦁'},
    {L:'M', l:'m', word:'milk', zh:'牛奶', emoji:'🥛'},
    {L:'N', l:'n', word:'nose', zh:'鼻子', emoji:'👃'},
    {L:'O', l:'o', word:'orange', zh:'橙子', emoji:'🍊'},
    {L:'P', l:'p', word:'panda', zh:'熊猫', emoji:'🐼'},
    {L:'Q', l:'q', word:'queen', zh:'王后', emoji:'👑'},
    {L:'R', l:'r', word:'rabbit', zh:'兔子', emoji:'🐰'},
    {L:'S', l:'s', word:'sun', zh:'太阳', emoji:'☀️'},
    {L:'T', l:'t', word:'tree', zh:'树', emoji:'🌳'},
    {L:'U', l:'u', word:'umbrella', zh:'雨伞', emoji:'☂️'},
    {L:'V', l:'v', word:'violin', zh:'小提琴', emoji:'🎻'},
    {L:'W', l:'w', word:'water', zh:'水', emoji:'💧'},
    {L:'X', l:'x', word:'fox', zh:'狐狸', emoji:'🦊'},
    {L:'Y', l:'y', word:'yellow', zh:'黄色', emoji:'🟡'},
    {L:'Z', l:'z', word:'zebra', zh:'斑马', emoji:'🦓'}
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

  const phonics = [
    {w:'cat', zh:'猫', e:'🐱'}, {w:'hat', zh:'帽子', e:'🎩'}, {w:'bag', zh:'书包', e:'🎒'},
    {w:'map', zh:'地图', e:'🗺️'}, {w:'fan', zh:'扇子', e:'🪭'}, {w:'bed', zh:'床', e:'🛏️'},
    {w:'hen', zh:'母鸡', e:'🐔'}, {w:'pen', zh:'笔', e:'🖊️'}, {w:'ten', zh:'十', e:'🔟'},
    {w:'red', zh:'红色', e:'🔴'}, {w:'pig', zh:'猪', e:'🐷'}, {w:'six', zh:'六', e:'6️⃣'},
    {w:'net', zh:'网', e:'🕸️'}, {w:'leg', zh:'腿', e:'🦵'}, {w:'sit', zh:'坐', e:'🪑'},
    {w:'dog', zh:'狗', e:'🐶'}, {w:'box', zh:'盒子', e:'📦'}, {w:'fox', zh:'狐狸', e:'🦊'},
    {w:'sun', zh:'太阳', e:'☀️'}, {w:'cup', zh:'杯子', e:'☕'}, {w:'bus', zh:'公交车', e:'🚌'},
    {w:'bug', zh:'小虫', e:'🐛'}, {w:'run', zh:'跑', e:'🏃'}, {w:'mud', zh:'泥巴', e:'🟤'}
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
  return {stages, alphabet, wordThemes, allWords, situations, phrases, phonics, reading, dailyRoutine};
})();

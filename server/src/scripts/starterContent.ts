import type { PageKind, PageText } from '../models/ContentPage.js';

/**
 * Starter pages so the public site is not empty on day one. They are general
 * information written for patients; the clinic can rewrite, illustrate or unpublish
 * any of them from the content screens.
 */
export interface StarterPage {
  kind: PageKind;
  slug: string;
  icon?: string;
  order: number;
  text: { fr: PageText; ar: PageText; en: PageText };
}

export const starterPages: StarterPage[] = [
  // ---------- Services ----------
  {
    kind: 'service',
    slug: 'reeducation-post-operatoire',
    icon: 'bone',
    order: 1,
    text: {
      fr: {
        title: 'Rééducation post-opératoire',
        summary: 'Ligamentoplastie, prothèse, fracture : un retour sûr à l’autonomie après une chirurgie.',
        body: 'Après une opération, la rééducation commence tôt et suit le protocole de votre chirurgien. Chaque étape est validée avant de passer à la suivante.\n\n- Contrôle de la douleur et du gonflement\n- Récupération des amplitudes\n- Renforcement progressif\n- Retour aux activités du quotidien et au sport',
      },
      ar: {
        title: 'إعادة التأهيل بعد العمليات الجراحية',
        summary: 'رباط صليبي، مفصل اصطناعي، كسر: عودة آمنة إلى الاستقلالية بعد الجراحة.',
        body: 'بعد العملية، يبدأ العلاج الطبيعي مبكرًا ويتبع بروتوكول الجرّاح. يتم التأكد من نجاح كل مرحلة قبل الانتقال إلى التالية.\n\n- التحكم في الألم والتورّم\n- استعادة مدى الحركة\n- تقوية تدريجية للعضلات\n- العودة إلى الأنشطة اليومية والرياضة',
      },
      en: {
        title: 'Post-operative rehabilitation',
        summary: 'Ligament repair, joint replacement, fracture: a safe return to independence after surgery.',
        body: 'After surgery, rehabilitation starts early and follows your surgeon’s protocol. Each stage is checked before moving to the next.\n\n- Control of pain and swelling\n- Recovery of range of motion\n- Progressive strengthening\n- Return to daily activities and sport',
      },
    },
  },
  {
    kind: 'service',
    slug: 'kinesitherapie-du-sport',
    icon: 'dumbbell',
    order: 2,
    text: {
      fr: {
        title: 'Kinésithérapie du sport',
        summary: 'Entorses, déchirures, tendinites : soigner la blessure et préparer le retour sur le terrain.',
        body: 'La prise en charge vise une reprise du sport sans récidive. Des tests de terrain permettent de décider ensemble du bon moment pour reprendre.\n\n- Bilan de la blessure et des facteurs de risque\n- Renforcement et travail de proprioception\n- Réathlétisation spécifique à votre sport',
      },
      ar: {
        title: 'العلاج الطبيعي الرياضي',
        summary: 'التواء، تمزّق، التهاب الأوتار: علاج الإصابة والاستعداد للعودة إلى الملعب.',
        body: 'يهدف العلاج إلى العودة إلى الرياضة دون تكرار الإصابة. تساعد الاختبارات الميدانية على تحديد الوقت المناسب للعودة معًا.\n\n- تقييم الإصابة وعوامل الخطر\n- التقوية وتمارين التوازن والإحساس العميق\n- إعادة التأهيل الخاصة برياضتك',
      },
      en: {
        title: 'Sports physiotherapy',
        summary: 'Sprains, tears, tendinitis: treating the injury and preparing your return to play.',
        body: 'Care aims at returning to sport without re-injury. Field tests help us decide together when you are ready.\n\n- Assessment of the injury and risk factors\n- Strengthening and balance training\n- Sport-specific return-to-play work',
      },
    },
  },
  {
    kind: 'service',
    slug: 'dos-et-rachis',
    icon: 'activity',
    order: 3,
    text: {
      fr: {
        title: 'Dos et rachis',
        summary: 'Lombalgies, cervicalgies, sciatiques : soulager et apprendre à protéger son dos.',
        body: 'Thérapie manuelle, exercices adaptés et conseils de posture pour réduire la douleur et éviter les rechutes.',
      },
      ar: {
        title: 'الظهر والعمود الفقري',
        summary: 'آلام أسفل الظهر والرقبة وعرق النسا: تخفيف الألم وتعلّم حماية الظهر.',
        body: 'علاج يدوي وتمارين ملائمة ونصائح حول الوضعيات الصحيحة لتخفيف الألم وتجنّب الانتكاس.',
      },
      en: {
        title: 'Back and spine',
        summary: 'Low back pain, neck pain, sciatica: relief, and learning to protect your back.',
        body: 'Manual therapy, tailored exercises and posture advice to reduce pain and prevent relapses.',
      },
    },
  },
  {
    kind: 'service',
    slug: 'reeducation-neurologique',
    icon: 'brain',
    order: 4,
    text: {
      fr: {
        title: 'Rééducation neurologique',
        summary: 'AVC, sclérose en plaques, Parkinson : retrouver équilibre, marche et autonomie.',
        body: 'Un travail régulier de l’équilibre, de la marche et des gestes du quotidien, adapté à l’évolution de chaque patient.',
      },
      ar: {
        title: 'إعادة التأهيل العصبي',
        summary: 'الجلطة الدماغية، التصلّب المتعدد، باركنسون: استعادة التوازن والمشي والاستقلالية.',
        body: 'عمل منتظم على التوازن والمشي وحركات الحياة اليومية، ملائم لتطوّر حالة كل مريض.',
      },
      en: {
        title: 'Neurological rehabilitation',
        summary: 'Stroke, multiple sclerosis, Parkinson’s: regaining balance, walking and independence.',
        body: 'Regular work on balance, walking and everyday movements, adapted to how each patient progresses.',
      },
    },
  },

  // ---------- Conditions ----------
  {
    kind: 'condition',
    slug: 'ligament-croise-anterieur',
    order: 1,
    text: {
      fr: {
        title: 'Ligament croisé antérieur (LCA)',
        summary: 'Rééducation après rupture du LCA, avec ou sans ligamentoplastie, jusqu’au retour au sport.',
        body: '## De quoi s’agit-il ?\n\nLe ligament croisé antérieur stabilise le genou. Sa rupture survient souvent lors d’un changement de direction ou d’une réception de saut, en football, handball ou ski.\n\n## Le déroulement de la rééducation\n\n- **Semaines 1 à 3** : diminuer le gonflement, retrouver l’extension complète, réveiller le quadriceps\n- **Semaines 3 à 8** : récupérer la flexion, marcher sans boiterie, renforcer en chaîne fermée\n- **Mois 2 à 4** : renforcement, proprioception, début de la course selon les tests\n- **Mois 4 à 9** : réathlétisation, sauts, changements de direction, tests de retour au sport\n\n## Bon à savoir\n\nLe retour au sport en pivot se fait rarement avant 9 mois. Les délais dépendent de votre chirurgie et de vos tests : chaque étape est validée avec vous.',
      },
      ar: {
        title: 'الرباط الصليبي الأمامي',
        summary: 'إعادة التأهيل بعد تمزّق الرباط الصليبي الأمامي، مع جراحة أو بدونها، حتى العودة إلى الرياضة.',
        body: '## ما هو؟\n\nيحافظ الرباط الصليبي الأمامي على ثبات الركبة. يحدث تمزّقه غالبًا عند تغيير الاتجاه أو عند الهبوط بعد القفز، في كرة القدم أو كرة اليد أو التزلج.\n\n## مراحل العلاج\n\n- **الأسابيع 1 إلى 3**: تخفيف التورّم، استعادة البسط الكامل للركبة وتنشيط العضلة الرباعية\n- **الأسابيع 3 إلى 8**: استعادة الثني، المشي دون عرج والتقوية\n- **الأشهر 2 إلى 4**: التقوية، تمارين التوازن وبداية الجري حسب الاختبارات\n- **الأشهر 4 إلى 9**: إعادة التأهيل الرياضي، القفز، تغيير الاتجاه واختبارات العودة إلى الرياضة\n\n## معلومة مهمّة\n\nنادرًا ما تكون العودة إلى رياضات الالتفاف قبل 9 أشهر. تختلف المدة حسب الجراحة ونتائج الاختبارات، ويتم التحقق من كل مرحلة معك.',
      },
      en: {
        title: 'Anterior cruciate ligament (ACL)',
        summary: 'Rehabilitation after an ACL tear, with or without reconstruction, through to return to sport.',
        body: '## What is it?\n\nThe anterior cruciate ligament keeps the knee stable. It often tears when changing direction or landing from a jump, in football, handball or skiing.\n\n## How rehabilitation goes\n\n- **Weeks 1 to 3**: reduce swelling, regain full extension, wake up the quadriceps\n- **Weeks 3 to 8**: regain bending, walk without a limp, closed-chain strengthening\n- **Months 2 to 4**: strengthening, balance work, starting to run based on tests\n- **Months 4 to 9**: return-to-sport training, jumps, cutting, return-to-sport tests\n\n## Good to know\n\nReturning to pivoting sports rarely happens before 9 months. Timing depends on your surgery and your tests, and each stage is checked with you.',
      },
    },
  },
  {
    kind: 'condition',
    slug: 'entorse-de-la-cheville',
    order: 2,
    text: {
      fr: {
        title: 'Entorse de la cheville',
        summary: 'Soigner l’entorse et éviter qu’elle ne se reproduise grâce au travail de l’équilibre.',
        body: '## Pourquoi une rééducation ?\n\nUne entorse mal soignée laisse souvent une cheville instable qui se tord à nouveau. La rééducation réduit nettement ce risque.\n\n## Les étapes\n\n- Contrôle de la douleur et de l’œdème, reprise de l’appui\n- Récupération de la mobilité de la cheville\n- Renforcement des muscles péroniers\n- Proprioception : exercices d’équilibre de plus en plus difficiles\n- Reprise progressive de la course et des sauts',
      },
      ar: {
        title: 'التواء الكاحل',
        summary: 'علاج الالتواء وتجنّب تكراره بفضل تمارين التوازن.',
        body: '## لماذا العلاج الطبيعي؟\n\nالالتواء غير المعالج جيدًا يترك غالبًا كاحلًا غير مستقر يلتوي من جديد. يقلّل العلاج الطبيعي هذا الخطر بشكل كبير.\n\n## المراحل\n\n- التحكم في الألم والتورّم والعودة إلى الارتكاز على القدم\n- استعادة حركة الكاحل\n- تقوية العضلات الشظوية\n- تمارين توازن تزداد صعوبة تدريجيًا\n- العودة التدريجية إلى الجري والقفز',
      },
      en: {
        title: 'Ankle sprain',
        summary: 'Treating the sprain and preventing it from happening again through balance training.',
        body: '## Why rehabilitation?\n\nA poorly treated sprain often leaves an unstable ankle that gives way again. Rehabilitation clearly lowers that risk.\n\n## The stages\n\n- Control of pain and swelling, back to weight bearing\n- Recovery of ankle mobility\n- Strengthening of the peroneal muscles\n- Balance exercises of increasing difficulty\n- Gradual return to running and jumping',
      },
    },
  },
  {
    kind: 'condition',
    slug: 'lombalgie',
    order: 3,
    text: {
      fr: {
        title: 'Lombalgie (mal de dos)',
        summary: 'Comprendre sa douleur, bouger à nouveau sans crainte et prévenir les récidives.',
        body: '## Une douleur fréquente\n\nLa plupart des lombalgies ne sont pas graves. Rester actif fait partie du traitement : le repos prolongé retarde la guérison.\n\n## Ce que nous faisons\n\n- Bilan et explications sur l’origine de la douleur\n- Thérapie manuelle pour soulager\n- Exercices de mobilité et de renforcement du tronc\n- Conseils pour le travail, le sport et le sommeil\n\nConsultez rapidement un médecin en cas de fièvre, de perte de force dans une jambe ou de troubles urinaires.',
      },
      ar: {
        title: 'آلام أسفل الظهر',
        summary: 'فهم الألم، العودة إلى الحركة دون خوف والوقاية من الانتكاس.',
        body: '## ألم شائع\n\nأغلب آلام أسفل الظهر ليست خطيرة. البقاء نشيطًا جزء من العلاج، أما الراحة الطويلة فتؤخّر الشفاء.\n\n## ما نقوم به\n\n- تقييم الحالة وشرح سبب الألم\n- علاج يدوي لتخفيف الألم\n- تمارين لتحسين الحركة وتقوية عضلات الجذع\n- نصائح للعمل والرياضة والنوم\n\nاستشر طبيبًا بسرعة في حال وجود حمّى أو ضعف في إحدى الساقين أو اضطرابات في التبوّل.',
      },
      en: {
        title: 'Low back pain',
        summary: 'Understanding your pain, moving again without fear and preventing relapses.',
        body: '## A common pain\n\nMost low back pain is not serious. Staying active is part of the treatment: long rest slows recovery.\n\n## What we do\n\n- Assessment and an explanation of where the pain comes from\n- Manual therapy for relief\n- Mobility and core strengthening exercises\n- Advice for work, sport and sleep\n\nSee a doctor quickly if you have a fever, weakness in a leg or bladder problems.',
      },
    },
  },
  {
    kind: 'condition',
    slug: 'epaule-coiffe-des-rotateurs',
    order: 4,
    text: {
      fr: {
        title: 'Épaule et coiffe des rotateurs',
        summary: 'Tendinopathie, rupture ou chirurgie de la coiffe : retrouver une épaule mobile et forte.',
        body: '## Les étapes\n\n- Soulager la douleur, y compris la nuit\n- Récupérer la mobilité de l’épaule\n- Renforcer les muscles de la coiffe et de l’omoplate\n- Reprendre les gestes au-dessus de la tête, le travail et le sport\n\nAprès une réparation chirurgicale, la rééducation suit le protocole du chirurgien et dure souvent plusieurs mois.',
      },
      ar: {
        title: 'الكتف والأوتار الدوّارة',
        summary: 'التهاب أو تمزّق أو جراحة الأوتار الدوّارة: استعادة كتف متحرك وقوي.',
        body: '## المراحل\n\n- تخفيف الألم بما في ذلك ألم الليل\n- استعادة حركة الكتف\n- تقوية عضلات الأوتار الدوّارة ولوح الكتف\n- العودة إلى رفع اليد فوق الرأس والعمل والرياضة\n\nبعد الإصلاح الجراحي، يتبع العلاج بروتوكول الجرّاح ويستمر غالبًا عدة أشهر.',
      },
      en: {
        title: 'Shoulder and rotator cuff',
        summary: 'Tendinopathy, tear or cuff surgery: regaining a mobile and strong shoulder.',
        body: '## The stages\n\n- Relieve pain, including at night\n- Regain shoulder mobility\n- Strengthen the rotator cuff and shoulder blade muscles\n- Return to overhead movements, work and sport\n\nAfter surgical repair, rehabilitation follows the surgeon’s protocol and often lasts several months.',
      },
    },
  },
  {
    kind: 'condition',
    slug: 'prothese-de-genou-ou-de-hanche',
    order: 5,
    text: {
      fr: {
        title: 'Prothèse de genou ou de hanche',
        summary: 'Remarcher avec assurance après la pose d’une prothèse.',
        body: '## Les objectifs\n\n- Diminuer la douleur et le gonflement\n- Récupérer la mobilité de l’articulation\n- Renforcer les muscles de la jambe\n- Remarcher sans aide technique, monter les escaliers, prévenir les chutes\n\nLes premières semaines sont décisives : la régularité des séances et des exercices à la maison fait la différence.',
      },
      ar: {
        title: 'المفصل الاصطناعي للركبة أو الورك',
        summary: 'العودة إلى المشي بثقة بعد تركيب مفصل اصطناعي.',
        body: '## الأهداف\n\n- تخفيف الألم والتورّم\n- استعادة حركة المفصل\n- تقوية عضلات الساق\n- المشي دون وسائل مساعدة، صعود الدرج والوقاية من السقوط\n\nالأسابيع الأولى حاسمة: الانتظام في الحصص وفي التمارين المنزلية يصنع الفرق.',
      },
      en: {
        title: 'Knee or hip replacement',
        summary: 'Walking confidently again after a joint replacement.',
        body: '## The goals\n\n- Reduce pain and swelling\n- Regain joint mobility\n- Strengthen the leg muscles\n- Walk without aids, climb stairs, prevent falls\n\nThe first weeks are decisive: regular sessions and home exercises make the difference.',
      },
    },
  },
];

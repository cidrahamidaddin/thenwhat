/*
  Languages: English and Arabic.

  Every piece of text in the app has a key. t('yourGoals') returns it in the
  current language. Text with something filled in is a small function:
  t('dayOf', 74, 365) → "Day 74 of 365" or "اليوم ٧٤ من ٣٦٥".

  Arabic is written right to left, so <html dir="rtl"> flips the layout
  (rows, grids, the side the back button is on). See app.css for the few
  things that need help, like arrows.

  Numbers go through num(): in Arabic they use Arabic-Indic digits (٠١٢٣).
  Dates go through the Intl formatter, always on the Gregorian calendar
  (an Arabic phone in Saudi Arabia would otherwise pick the Hijri one).
*/
const KEY = 'thenwhat.lang';

export function getLang() {
  const saved = localStorage.getItem(KEY);
  if (saved === 'ar' || saved === 'en') return saved;
  // Nothing chosen yet: follow the phone's language.
  return navigator.language?.startsWith('ar') ? 'ar' : 'en';
}

export function setLang(lang) {
  localStorage.setItem(KEY, lang);
  apply();
}

function apply() {
  const lang = getLang();
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
}
apply();

// "-u-nu-arab-ca-gregory" = Arabic-Indic numbers, Gregorian calendar.
export const locale = () => (getLang() === 'ar' ? 'ar-SA-u-nu-arab-ca-gregory' : 'en-US');

// 2027 → "2027" or "٢٠٢٧" (no thousands comma: these are years and counts)
export const num = (n) => new Intl.NumberFormat(locale(), { useGrouping: false }).format(n);

// Turns digits typed in Arabic (or Persian) into normal ones, for reading
// what someone typed in a number box: "١٢" → "12".
export function toLatinDigits(text) {
  return String(text)
    .replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x0660)
    .replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x06F0);
}

// ---- Dates -------------------------------------------------------------------
const fmt = (date, options) => date.toLocaleDateString(locale(), options);

export const monthName = (m) => fmt(new Date(2027, m, 1), { month: 'long' });
// Chips: "Jan" in English; Arabic month names are already short.
export const monthShort = (m) => (getLang() === 'ar' ? monthName(m) : monthName(m).slice(0, 3));
// "Monday, March 15, 2027" / "الاثنين، ١٥ مارس ٢٠٢٧"
export const dateLong = (d) => fmt(d, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
// "March 31" / "٣١ مارس"
export const dateMonthDay = (d) => fmt(d, { month: 'long', day: 'numeric' });
// "March 31, 2027" / "٣١ مارس ٢٠٢٧"
export const dateFull = (d) => fmt(d, { month: 'long', day: 'numeric', year: 'numeric' });

// ---- Arabic plurals --------------------------------------------------------------
// Arabic changes the noun with the number: يوم واحد، يومين، ٣ أيام، ١١ يومًا، ١٠٠ يوم.
// Intl.PluralRules tells us which form a number needs.
// The Arabic text below always uses Arabic digits, whatever language was
// active when this file loaded.
const arNum = (n) => new Intl.NumberFormat('ar-SA-u-nu-arab', { useGrouping: false }).format(n);
const arRules = new Intl.PluralRules('ar');
function arDays(n) {
  const forms = {
    zero: `${arNum(n)} يوم`, one: 'يوم واحد', two: 'يومين',
    few: `${arNum(n)} أيام`, many: `${arNum(n)} يومًا`, other: `${arNum(n)} يوم`,
  };
  return forms[arRules.select(n)];
}

function arGoals(n) {
  const forms = {
    zero: `${arNum(n)} هدف`, one: 'هدفًا واحدًا', two: 'هدفين',
    few: `${arNum(n)} أهداف`, many: `${arNum(n)} هدفًا`, other: `${arNum(n)} هدف`,
  };
  return forms[arRules.select(n)];
}

// ---- The text ----------------------------------------------------------------
// Arabic uses the masculine "you" as the general form, like most Arabic apps.
const STRINGS = {
  en: {
    appName: 'Then what?',
    loading: 'Loading',
    backHome: 'Back to home',
    back: 'Back',
    signOut: 'Sign out',
    tryAgain: 'Try again',
    cancel: 'Cancel',
    completed: 'completed',
    completedHeading: 'Completed',
    congratsTitle: 'Congratulations!',
    congratsMessage: 'You worked hard and you achieved your goal. You should be proud of yourself! Keep it up.',
    congratsButton: 'Thank you',
    ok: 'OK',

    // Load error (main.js)
    loadErrorTitle: "Couldn't load your goals",
    loadErrorServer: "This is a problem on the app's side, not yours. Please try again later.",
    loadErrorNetwork: 'Check your internet connection and try again.',

    // Dates
    today: 'Today',
    tomorrow: 'Tomorrow',
    inDays: (n) => `in ${n} days`,

    // Home
    account: 'Account and more',
    startsIn: (year, n) => `${year} starts in ${n} ${n === 1 ? 'day' : 'days'}`,
    firstCheckIn: 'First check-in',
    yearDone: (year) => `${year} is done`,
    yourYear: 'Your year',
    seeReview: 'See the review',
    dayOf: (d, total) => `Day ${d} of ${total}`,
    nextCheckIn: 'Next check-in',
    checkIn: 'Check-in',
    openJar: 'Open jar',
    openJarLabel: (n, total) => `Open jar, ${n} of ${total} marbles`,
    numberProgress: (c, t, unit) => `${c} of ${t} ${unit}`,
    stepsProgress: (d, total) => `${d} of ${total} steps`,
    nextStep: (text) => ` · next: ${text.toLowerCase()}`,
    allDone: ' · all done',
    yesnoMeta: 'Yes/no goal · tick it when you achieve it',
    yesnoAchieved: 'Yes/no goal · achieved',
    achievedLabel: 'I achieved this goal',
    addedOn: (d) => `Added ${d}`,
    achievedOn: (d) => `Achieved ${d}`,
    addFirstTitle: 'Add your first goal',
    addFirstText: 'A yes/no to tick when you get there, a number to reach, or steps to tick off.',
    deleteAccount: 'Delete account',
    deleteTitle1: 'Leaving already?',
    deleteMsg1: '2027 is waiting for you to change the world. Are you sure you want to delete your account?',
    deleteStay: 'I’ll stay',
    deleteGo: 'Delete',
    deleteTitle2: 'Really, really sure?',
    deleteMsg2: 'This deletes all your goals, your progress and your sealed letter. Forever. Future you will be very confused.',
    deleteKeep: 'Keep my account',
    deleteYes: 'Yes, delete it all',
    deleteReauthTitle: 'One last step',
    deleteReauthMsg: 'To keep your account safe, sign in with Google once more so we know it’s really you.',
    deleteReauthGo: 'Continue',
    deleting: 'Deleting your account…',
    deleteFailed: 'Couldn’t delete your account. Check your connection and try again.',
    deleteOffline: 'You’re offline. Connect to the internet to delete your account.',
    goodbye: 'Your account is deleted. If you ever want to come back, we’ll be here.',
    privacyTitle: 'Privacy',
    privacyUpdated: (d) => `Last updated ${d}`,
    importTitle: 'Add from a list',
    importLink: 'Add from a list or photo',
    importFromEditor: 'Have a list already? Add from a list or photo',
    importEmpty: 'Already wrote your goals somewhere? Paste them or use a photo.',
    importIntro: 'Already wrote your goals down? Paste the list, or use a photo of it. Each line becomes a goal.',
    importPaste: 'Your list',
    importPlaceholder: 'Read 12 books\nRun a 5K\nLearn to cook',
    importPhoto: 'Use a photo',
    importReading: (p) => `Reading your photo… ${num(p)}%`,
    importPhotoDone: 'Done. Check the text above and fix anything that was misread.',
    importPhotoEmpty: "Couldn't find any text in that photo. Try a clearer, closer photo.",
    importPhotoFailed: "Couldn't read the photo. Check your connection and try again.",
    importFind: 'Find goals',
    importNothing: 'Paste a list or use a photo first.',
    importReview: 'Your goals',
    importReviewHelp: 'Untick anything that isn’t a goal and fix the wording. They’re added as yes/no goals: you can change any of them later.',
    importKeep: 'Add this goal',
    importAdd: (n) => (n === 1 ? 'Add 1 goal' : `Add ${num(n)} goals`),
    importBack: 'Edit the list',
    shareGoals: (year) => `Share my ${year} goals`,
    yourGoals: 'Your goals',
    navGoals: 'Goals',
    navJar: 'Jar',
    navLetter: 'Letter',
    navLabel: 'Main',
    madeBy: 'Made by',
    makerName: 'Cidra',
    addGoal: 'Add a goal',

    // Jar view
    yourJar: 'Your jar',
    jarLabel: (n, total) => `Jar with ${n} of ${total} marbles`,
    jarCount: (n, total) => `${n} of ${total} marbles`,
    months: 'Months',
    jarHint: 'Choose a month to see its layer and read its note.',
    noNote: 'No note this month.',
    checkInOn: (date, when) => `Check-in on ${date}, ${when.toLowerCase()}.`,
    noCheckIn: 'No check-in this month.',
    notStarted: "This month hasn't started yet.",

    // Goal editor
    kindNumber: 'Number',
    kindNumberHelp: 'Count up to a target, like reading 12 books.',
    kindSteps: 'Steps',
    kindStepsHelp: 'Tick off smaller pieces, like join a gym, then run a 5K.',
    kindYesno: 'Yes/no',
    kindYesnoHelp: 'Done or not done, like keeping a GPA. Tick it whenever you achieve it.',
    done: 'Done',
    stepDone: 'Step done',
    step: 'Step',
    stepPlaceholder: 'A smaller step',
    removeStep: 'Remove step',
    deleteNewNote: 'You can delete a goal for 7 days after adding it. After that, deleting opens again in June.',
    deleteUntil: (date) => `You can delete this goal until ${date}. After that, deleting opens again in June.`,
    deleteBefore2027: 'Until 2027 starts you can delete goals any time. From January: for 7 days after adding one, and in June.',
    deleteJune: 'It’s June, the halfway point: you can delete any goal this month.',
    deleteGoal: 'Delete goal',
    deleteNote: "You can delete goals in June, at the halfway point. In December's review you can also let any goal go.",
    goal: 'Goal',
    goalGone: "This goal doesn't exist any more.",
    backNoSave: 'Back without saving',
    newGoal: 'New goal',
    editGoal: 'Edit goal',
    editButton: 'Edit',
    viewKindYesno: 'Yes or no goal',
    viewKindNumber: 'Number goal',
    viewKindSteps: 'Goal with steps',
    viewAchieved: 'Achieved',
    viewNotYet: 'Not achieved yet',
    whyMatters: 'Why it matters',
    viewHint: 'To change this goal or tick off progress, tap Edit.',
    titlePlaceholder: (year) => `What do you want to do in ${year}?`,
    kind: 'Kind',
    target: 'Target',
    targetPlaceholder: 'e.g. 12',
    ofWhat: 'Of what',
    ofWhatPlaceholder: 'e.g. books',
    optional: '(optional)',
    soFar: 'So far',
    steps: 'Steps',
    addStep: 'Add a step',
    category: 'Category',
    chooseCategory: 'Choose a category',
    addOwnCategory: 'Add your own...',
    newCategory: 'New category',
    newCategoryPlaceholder: 'e.g. Travel',
    why: 'Why',
    whyPlaceholder: "Why does this goal matter to you? You'll see it at each check-in.",
    addGoalButton: 'Add goal',
    saveChanges: 'Save changes',
    errTitle: 'Give your goal a name.',
    errTarget: 'The target needs to be a whole number, 1 or more.',
    errCurrent: '"So far" needs to be a whole number.',
    errSteps: 'Add at least two steps.',
    errCategory: 'Pick a category, or add your own.',
    deleteTitle: 'Delete this goal?',
    deleteMessage: (title) => `"${title}" and its progress will be removed. This can't be undone.`,
    delete: 'Delete',
    thisGoal: 'this goal',

    // Categories (stored in English; shown in the current language)
    categories: {},

    // Menu
    accountTitle: 'Account',
    signedIn: 'Signed in',
    appearance: 'Appearance',
    themeAuto: 'Automatic',
    themeLight: 'Light',
    themeDark: 'Dark',
    themeHelp: "Automatic follows your phone's setting.",
    language: 'Language',
    more: 'More',
    letterTitle: 'Letter to future me',
    tourTitle: 'How it works',
    tourReplay: 'How it works',
    tourSkip: 'Skip',
    tourNext: 'Next',
    tourStart: 'Start the tour',
    tourDone: 'Let’s go',
    tourCount: (n, total) => `${n} of ${total}`,
    tourWelcomeTitle: 'Welcome to Then what?',
    tourWelcome: 'Most New Year’s goals are forgotten by February. This app keeps yours with you all through 2027, for the other 364 days too. Here’s a quick tour of how it works.',
    tourHome: 'This is your home screen. It shows today’s date, how far into 2027 you are, and when your next check-in is.',
    tourJar: 'This jar is your year. Every day of 2027 drops one marble into it. Let’s open it.',
    tourJarFull: 'Here’s how your jar could look by August: one marble for every day so far, and a new color for each month.',
    tourMonths: 'At the end of each month you check in: how did it go? You can write a short note too. Let’s open March.',
    tourNote: 'Your note from March shows here, so you can look back at how each month went.',
    tourLayer: 'And March’s marbles light up in the jar. Now let’s try July.',
    tourNoteJuly: 'Every month you check in becomes a layer of your jar, with its own note.',
    tourAdd: 'Now, your goals. Tap + to add one.',
    tourTitleField: 'First, write your goal. Short and clear works best.',
    tourKinds: 'Then choose how you’ll track it. There are three kinds. Let’s look at each one.',
    tourYesno: 'Yes/no: done or not done, like getting your driving license. Tick “I achieved this goal” on the day you do it.',
    tourNumber: 'Number: something you count, like 12 books. Each time you finish one, add it to “So far” and the bar fills up.',
    tourSteps: 'Steps: a big goal broken into smaller ones, like run a 5K, then a 10K. Tick each step as you finish it.',
    tourCategory: 'Pick a category, or make your own. Each category has its own color.',
    tourWhy: 'Write why this goal matters to you. You’ll see it at each check-in, on the days it feels hard.',
    tourSave: 'Tap Add goal and it’s saved. (This one won’t be: it’s just the tour.)',
    tourDelete: 'Choose goals you mean. After adding a goal, you have 7 days to delete it. After that, deleting opens again only in June, at the halfway point. Until 2027 starts, you can delete any time.',
    tourImport: 'Already wrote your goals in your notes or on paper? Add them all at once from a list or a photo.',
    tourView: 'Tap a goal on your list to see it: its progress, its steps and why it matters to you. Looking can\'t change anything by accident.',
    tourEdit: 'To change it or tick off progress, tap Edit at the top.',
    tourTick: 'Done a step? Tick it off. Here, the last step: running the 10K.',
    tourFinishTitle: 'You did it',
    tourFinish: 'When you finish a goal, you get a celebration, and the goal moves to your Completed list.',
    tourAccount: 'Your account page has your settings, sharing, and one more thing.',
    tourShare: 'Turn your goals into an image to share. You choose which goals show, or keep them a secret.',
    tourLetterLink: 'The best part: a letter to future you. Let’s open it.',
    tourLetter: 'Write to the person you’ll be at the end of 2027: what you hope for, what worries you, what you want to remember. Your draft is saved as you type.',
    tourSeal: (date) => `When it’s ready, seal it. Then nobody can open it, not even you, until ${date}.`,
    tourSealed: (date) => `Your letter is sealed. It opens on ${date}.`,
    tourEndTitle: 'That’s it!',
    tourEnd: '2027 is waiting for you. Start with one goal. You can watch this tour again any time from your account page.',
    signOutTitle: 'Sign out?',
    signOutMessage: 'Your goals stay saved in your account. Sign in again to see them.',

    // Sign-in
    tagline: 'For the other 364 days.',
    signInText: (year) => `Set your ${year} goals, check in at the end of every month, and see what you did on December 31.`,
    continueGoogle: 'Continue with Google',
    signInJar: 'A jar filling with marbles',
    errPopupBlocked: 'Your browser blocked the sign-in window. Allow pop-ups for this site and try again.',
    errOffline: 'No internet connection. Check it and try again.',
    errSignIn: (code) => `Sign-in didn't work${code ? ` (${code})` : ''}. Please try again.`,

    // Share image
    noGoalsToShare: 'Add a goal first, then come back here to share your goals.',
    sharePreview: 'Preview of the image',
    chooseGoals: 'Choose which goals to share',
    chooseOne: 'No goals ticked: the image keeps them a secret.',
    secretTitle: (n, year) => `I've set ${num(n)} ${n === 1 ? 'goal' : 'goals'} for ${year}.`,
    secretLine: (n) => `Keeping ${n === 1 ? 'it' : 'them'} to myself for now.`,
    shareImage: 'Share goals',
    shareYours: 'Write yours:',
    imageLook: 'Image colors',
    saveImage: 'Save image',
    shareHint: 'On your phone, Share opens the share sheet: pick X and the image is attached. Or save it and add it to a post yourself.',
    imageTitle: (year) => `My ${year} goals`,
    shareCaption: (year, url) => `My ${year} goals #ThenWhat_2027\n\nWrite yours: ${url}`,
    imageFooter: 'for the other 364 days',

    // Letter
    backAccount: 'Back to account',
    toBeOpened: (date) => `To be opened ${date}`,
    yourLetter: 'Your letter',
    letterPlaceholder: 'Dear me,',
    draftSaved: 'Draft saved on this device',
    charsLeft: (n) => `${n} characters left`,
    letterHelp: (date) => `Once sealed, you can't read it until ${date}.`,
    sealLetter: 'Seal letter',
    writeFirst: 'Write something first.',
    sealOffline: "You're offline. Connect to the internet to seal your letter. Your draft is saved.",
    sealTitle: 'Seal your letter?',
    sealMessage: (date) => `You won't be able to read it until ${date}.`,
    sealing: 'Sealing...',
    alreadySealed: 'This letter is already sealed.',
    sealFailed: "Couldn't seal your letter. Check your connection and try again. Your draft is saved.",
    sealed: 'Sealed',
    sealedOn: (date) => `Sealed on ${date}`,
    opens: (date, when) => `Opens ${date} · ${when}`,
    fromYou: (date) => `From you, ${date}`,
    openLetter: 'Open letter',
    opening: 'Opening...',
    openFailed: "Couldn't open your letter. Check your connection and try again.",
    written: (date) => `Written ${date}`,
    noLetter: "You didn't write a letter this year.",
  },

  ar: {
    appName: 'وبعدين؟',
    loading: 'جارٍ التحميل',
    backHome: 'العودة إلى الرئيسية',
    back: 'رجوع',
    signOut: 'تسجيل الخروج',
    tryAgain: 'حاول مرة أخرى',
    cancel: 'إلغاء',
    completed: 'مكتمل',
    completedHeading: 'أهداف حققتها',
    congratsTitle: 'مبروك!',
    congratsMessage: 'اجتهدت وحققت هدفك. يحق لك أن تفخر بنفسك! استمر.',
    congratsButton: 'شكرًا',
    ok: 'حسنًا',

    loadErrorTitle: 'تعذّر تحميل أهدافك',
    loadErrorServer: 'المشكلة من جهة التطبيق، لا منك. حاول مرة أخرى لاحقًا.',
    loadErrorNetwork: 'تحقّق من اتصالك بالإنترنت وحاول مرة أخرى.',

    today: 'اليوم',
    tomorrow: 'غدًا',
    inDays: (n) => `بعد ${arDays(n)}`,

    account: 'الحساب والمزيد',
    startsIn: (year, n) => `يبدأ ${year} بعد ${arDays(n)}`,
    firstCheckIn: 'أول متابعة',
    yearDone: (year) => `انتهى عام ${year}`,
    yourYear: 'سنتك',
    seeReview: 'شاهد المراجعة',
    dayOf: (d, total) => `اليوم ${d} من ${total}`,
    nextCheckIn: 'المتابعة القادمة',
    checkIn: 'المتابعة',
    openJar: 'افتح الجرّة',
    openJarLabel: (n, total) => `افتح الجرّة، ${n} من ${total} كرة`,
    numberProgress: (c, t, unit) => `${c} من ${t} ${unit}`,
    stepsProgress: (d, total) => `الخطوات: ${d} من ${total}`,
    nextStep: (text) => ` · التالي: ${text}`,
    allDone: ' · اكتملت كلها',
    yesnoMeta: 'هدف نعم/لا · علّمه عندما تحققه',
    yesnoAchieved: 'هدف نعم/لا · تحقق',
    achievedLabel: 'حققت هذا الهدف',
    addedOn: (d) => `أُضيف في ${d}`,
    achievedOn: (d) => `تحقق في ${d}`,
    addFirstTitle: 'أضف هدفك الأول',
    addFirstText: 'هدف نعم/لا تعلّمه عندما تحققه، أو رقم تصل إليه، أو خطوات تنجزها واحدة تلو الأخرى.',
    deleteAccount: 'حذف الحساب',
    deleteTitle1: 'ستغادر بهذه السرعة؟',
    deleteMsg1: 'عام ٢٠٢٧ ينتظرك لتغيّر العالم. هل أنت متأكد أنك تريد حذف حسابك؟',
    deleteStay: 'سأبقى',
    deleteGo: 'احذف',
    deleteTitle2: 'متأكد؟ متأكد جدًا؟',
    deleteMsg2: 'سيُحذف كل شيء: أهدافك، وتقدمك، ورسالتك المختومة. إلى الأبد. ونفسك في المستقبل ستستغرب كثيرًا.',
    deleteKeep: 'أبقِ حسابي',
    deleteYes: 'نعم، احذف كل شيء',
    deleteReauthTitle: 'خطوة أخيرة',
    deleteReauthMsg: 'لحماية حسابك، سجّل الدخول بحساب Google مرة أخرى لنتأكد أنه أنت.',
    deleteReauthGo: 'متابعة',
    deleting: 'جارٍ حذف حسابك…',
    deleteFailed: 'تعذّر حذف حسابك. تحقق من اتصالك وحاول مجددًا.',
    deleteOffline: 'أنت غير متصل. اتصل بالإنترنت لحذف حسابك.',
    goodbye: 'تم حذف حسابك. إن أردت العودة يومًا، ستجدنا هنا.',
    privacyTitle: 'الخصوصية',
    privacyUpdated: (d) => `آخر تحديث: ${d}`,
    importTitle: 'أضف من قائمة',
    importLink: 'أضف من قائمة أو صورة',
    importFromEditor: 'عندك قائمة جاهزة؟ أضف من قائمة أو صورة',
    importEmpty: 'كتبت أهدافك في مكان آخر؟ الصقها أو استخدم صورة.',
    importIntro: 'كتبت أهدافك من قبل؟ الصق القائمة، أو استخدم صورة لها. كل سطر يصبح هدفًا.',
    importPaste: 'قائمتك',
    importPlaceholder: 'قراءة ١٢ كتابًا\nالجري ٥ كيلومترات\nتعلّم الطبخ',
    importPhoto: 'استخدم صورة',
    importReading: (p) => `جارٍ قراءة الصورة… ${num(p)}٪`,
    importPhotoDone: 'تم. راجع النص أعلاه وصحّح أي كلمة قُرئت خطأ.',
    importPhotoEmpty: 'لم نجد نصًا في الصورة. جرّب صورة أوضح وأقرب.',
    importPhotoFailed: 'تعذّرت قراءة الصورة. تحقق من اتصالك وحاول مجددًا.',
    importFind: 'استخرج الأهداف',
    importNothing: 'الصق قائمة أو استخدم صورة أولًا.',
    importReview: 'أهدافك',
    importReviewHelp: 'ألغِ تحديد ما ليس هدفًا وعدّل الصياغة. تُضاف كأهداف نعم/لا، ويمكنك تغيير أي منها لاحقًا.',
    importKeep: 'أضف هذا الهدف',
    importAdd: (n) => (n === 1 ? 'أضف هدفًا واحدًا' : n === 2 ? 'أضف هدفين' : `أضف ${num(n)} ${n <= 10 ? 'أهداف' : 'هدفًا'}`),
    importBack: 'عدّل القائمة',
    shareGoals: (year) => `شارك أهدافي لعام ${year}`,
    yourGoals: 'أهدافك',
    navGoals: 'الأهداف',
    navJar: 'الجرّة',
    navLetter: 'الرسالة',
    navLabel: 'القائمة الرئيسية',
    madeBy: 'من صنع',
    makerName: 'سدرا',
    addGoal: 'أضف هدفًا',

    yourJar: 'جرّتك',
    jarLabel: (n, total) => `جرّة فيها ${n} من ${total} كرة`,
    jarCount: (n, total) => `${n} من ${total} كرة`,
    months: 'الأشهر',
    jarHint: 'اختر شهرًا لترى طبقته وتقرأ ملاحظته.',
    noNote: 'لا توجد ملاحظة لهذا الشهر.',
    checkInOn: (date, when) => `المتابعة في ${date}، ${when}.`,
    noCheckIn: 'لم تُسجَّل متابعة هذا الشهر.',
    notStarted: 'لم يبدأ هذا الشهر بعد.',

    kindNumber: 'رقم',
    kindNumberHelp: `عُدّ حتى تصل إلى هدفك، مثل قراءة ${arNum(12)} كتابًا.`,
    kindSteps: 'خطوات',
    kindStepsHelp: `أنجز أجزاء أصغر واحدًا تلو الآخر، مثل الاشتراك في نادٍ ثم الجري ${arNum(5)} كم.`,
    kindYesno: 'نعم/لا',
    kindYesnoHelp: 'إما أن تحققه أو لا، مثل الحفاظ على معدلك. علّمه متى ما حققته.',
    done: 'تمت',
    stepDone: 'تمت الخطوة',
    step: 'خطوة',
    stepPlaceholder: 'خطوة أصغر',
    removeStep: 'احذف الخطوة',
    deleteNewNote: 'يمكنك حذف الهدف خلال ٧ أيام من إضافته. بعدها يُفتح الحذف مرة أخرى في يونيو.',
    deleteUntil: (date) => `يمكنك حذف هذا الهدف حتى ${date}. بعدها يُفتح الحذف مرة أخرى في يونيو.`,
    deleteBefore2027: 'حتى بداية ٢٠٢٧ يمكنك حذف أهدافك في أي وقت. ومن يناير: خلال ٧ أيام من إضافة الهدف، وفي شهر يونيو.',
    deleteJune: 'نحن في يونيو، منتصف العام: يمكنك حذف أي هدف هذا الشهر.',
    deleteGoal: 'احذف الهدف',
    deleteNote: 'يمكنك حذف الأهداف في يونيو، في منتصف السنة. وفي مراجعة ديسمبر يمكنك أيضًا التخلّي عن أي هدف.',
    goal: 'الهدف',
    goalGone: 'هذا الهدف لم يعد موجودًا.',
    backNoSave: 'رجوع بدون حفظ',
    newGoal: 'هدف جديد',
    editGoal: 'تعديل الهدف',
    editButton: 'تعديل',
    viewKindYesno: 'هدف بنعم أو لا',
    viewKindNumber: 'هدف برقم',
    viewKindSteps: 'هدف بخطوات',
    viewAchieved: 'تحقّق',
    viewNotYet: 'لم يتحقق بعد',
    whyMatters: 'لماذا يهمّك',
    viewHint: 'لتغيير هذا الهدف أو تسجيل تقدّمك، اضغط تعديل.',
    titlePlaceholder: (year) => `ماذا تريد أن تحقق في ${year}؟`,
    kind: 'النوع',
    target: 'العدد المستهدف',
    targetPlaceholder: `مثلًا ${arNum(12)}`,
    ofWhat: 'ماذا تعدّ',
    ofWhatPlaceholder: 'مثلًا كتب',
    optional: '(اختياري)',
    soFar: 'حتى الآن',
    steps: 'الخطوات',
    addStep: 'أضف خطوة',
    category: 'الفئة',
    chooseCategory: 'اختر فئة',
    addOwnCategory: 'أضف فئتك...',
    newCategory: 'فئة جديدة',
    newCategoryPlaceholder: 'مثلًا السفر',
    why: 'لماذا',
    whyPlaceholder: 'لماذا يهمّك هذا الهدف؟ ستراه في كل متابعة.',
    addGoalButton: 'أضف الهدف',
    saveChanges: 'احفظ التغييرات',
    errTitle: 'اكتب اسمًا لهدفك.',
    errTarget: `العدد المستهدف يجب أن يكون عددًا صحيحًا، ${arNum(1)} أو أكثر.`,
    errCurrent: '«حتى الآن» يجب أن يكون عددًا صحيحًا.',
    errSteps: 'أضف خطوتين على الأقل.',
    errCategory: 'اختر فئة، أو أضف فئتك.',
    deleteTitle: 'حذف هذا الهدف؟',
    deleteMessage: (title) => `سيُحذف «${title}» مع تقدّمك فيه. لا يمكن التراجع عن ذلك.`,
    delete: 'احذف',
    thisGoal: 'هذا الهدف',

    categories: {
      'Academic': 'دراسة',
      'Career': 'العمل',
      'Health and fitness': 'الصحة واللياقة',
      'Personal': 'شخصي',
      'Relationships': 'العلاقات',
      'Money': 'المال',
      'Religion': 'الدين',
      'Other': 'أخرى',
    },

    accountTitle: 'الحساب',
    signedIn: 'تم تسجيل الدخول',
    appearance: 'المظهر',
    themeAuto: 'تلقائي',
    themeLight: 'فاتح',
    themeDark: 'داكن',
    themeHelp: 'التلقائي يتبع إعداد جهازك.',
    language: 'اللغة',
    more: 'المزيد',
    letterTitle: 'رسالة إلى المستقبل',
    tourTitle: 'كيف يعمل التطبيق',
    tourReplay: 'كيف يعمل التطبيق',
    tourSkip: 'تخطَّ',
    tourNext: 'التالي',
    tourStart: 'ابدأ الجولة',
    tourDone: 'لنبدأ',
    tourCount: (n, total) => `${n} من ${total}`,
    tourWelcomeTitle: 'أهلًا بك في وبعدين؟',
    tourWelcome: 'معظم أهداف السنة الجديدة تُنسى قبل فبراير. هذا التطبيق يُبقي أهدافك معك طوال عام ٢٠٢٧، في باقي الأيام الـ٣٦٤ أيضًا. إليك جولة سريعة لترى كيف يعمل.',
    tourHome: 'هذه شاشتك الرئيسية. تعرض تاريخ اليوم، وأين وصلت من عام ٢٠٢٧، وموعد متابعتك القادمة.',
    tourJar: 'هذه الجرة هي سنتك. كل يوم من ٢٠٢٧ تسقط فيها كرة واحدة. لنفتحها.',
    tourJarFull: 'هكذا قد تبدو جرتك في أغسطس: كرة لكل يوم مضى، ولون جديد لكل شهر.',
    tourMonths: 'في نهاية كل شهر تتابع: كيف كان شهرك؟ ويمكنك كتابة ملاحظة قصيرة أيضًا. لنفتح مارس.',
    tourNote: 'تظهر هنا ملاحظتك من مارس، لتتذكر كيف مضى كل شهر.',
    tourLayer: 'وتضيء كرات مارس في الجرة. لنجرّب يوليو.',
    tourNoteJuly: 'كل شهر تتابعه يصبح طبقة في جرتك، ومعه ملاحظته.',
    tourAdd: 'والآن أهدافك. اضغط على + لتضيف هدفًا.',
    tourTitleField: 'أولًا، اكتب هدفك. الأقصر والأوضح أفضل.',
    tourKinds: 'ثم اختر كيف ستتابعه. هناك ثلاثة أنواع، لنرَ كل واحد منها.',
    tourYesno: 'نعم/لا: إما أن يتحقق أو لا، مثل الحصول على رخصة القيادة. ضع علامة على «حققت هذا الهدف» يوم تحققه.',
    tourNumber: 'رقم: شيء تعدّه، مثل ١٢ كتابًا. كلما أنهيت واحدًا أضفه إلى «حتى الآن» ويمتلئ الشريط.',
    tourSteps: 'خطوات: هدف كبير مقسّم إلى أهداف أصغر، مثل الركض ٥ كم ثم ١٠ كم. ضع علامة على كل خطوة عندما تنهيها.',
    tourCategory: 'اختر فئة، أو أنشئ فئتك الخاصة. لكل فئة لونها.',
    tourWhy: 'اكتب لماذا يهمك هذا الهدف. ستراه في كل متابعة، في الأيام الصعبة.',
    tourSave: 'اضغط «أضف الهدف» ليُحفظ. (هذا الهدف لن يُحفظ، إنها مجرد جولة.)',
    tourDelete: 'اختر أهدافًا تعنيها. بعد إضافة الهدف لديك ٧ أيام لحذفه، وبعدها لا يُفتح الحذف إلا في يونيو، منتصف العام. وحتى بداية ٢٠٢٧ يمكنك الحذف في أي وقت.',
    tourImport: 'كتبت أهدافك في الملاحظات أو على ورقة؟ أضفها كلها مرة واحدة من قائمة أو من صورة.',
    tourView: 'اضغط على هدف في قائمتك لتراه: تقدّمك وخطواته ولماذا يهمّك. المشاهدة لا تغيّر شيئًا بالخطأ.',
    tourEdit: 'لتغييره أو تسجيل تقدّمك، اضغط تعديل في الأعلى.',
    tourTick: 'أنهيت خطوة؟ ضع علامة عليها. هنا الخطوة الأخيرة: الجري ١٠ كم.',
    tourFinishTitle: 'لقد فعلتها',
    tourFinish: 'عندما تُنهي هدفًا، تحصل على احتفال، وينتقل الهدف إلى قائمة الأهداف المكتملة.',
    tourAccount: 'في صفحة حسابك إعداداتك، والمشاركة، وشيء آخر.',
    tourShare: 'حوّل أهدافك إلى صورة تشاركها. أنت تختار ما يظهر منها، أو تبقيها سرًّا.',
    tourLetterLink: 'وأجمل ما فيه: رسالة إلى نفسك في المستقبل. لنفتحها.',
    tourLetter: 'اكتب للشخص الذي ستكونه في نهاية ٢٠٢٧: ما تتمناه، وما يقلقك، وما تريد أن تتذكره. تُحفظ مسودتك وأنت تكتب.',
    tourSeal: (date) => `عندما تجهز، اختمها. بعدها لن يستطيع أحد فتحها، ولا حتى أنت، حتى ${date}.`,
    tourSealed: (date) => `رسالتك مختومة، وتُفتح في ${date}.`,
    tourEndTitle: 'هذا كل شيء!',
    tourEnd: 'عام ٢٠٢٧ ينتظرك. ابدأ بهدف واحد. يمكنك مشاهدة هذه الجولة مرة أخرى من صفحة حسابك.',
    signOutTitle: 'تسجيل الخروج؟',
    signOutMessage: 'تبقى أهدافك محفوظة في حسابك. سجّل الدخول مرة أخرى لتراها.',

    tagline: `للأيام الـ${arNum(364)} الأخرى.`,
    signInText: (year) => `ضع أهدافك لعام ${year}، وتابعها في نهاية كل شهر، وانظر ماذا أنجزت في ${arNum(31)} ديسمبر.`,
    continueGoogle: 'المتابعة باستخدام Google',
    signInJar: 'جرّة تمتلئ بالكرات',
    errPopupBlocked: 'منع متصفحك نافذة تسجيل الدخول. اسمح بالنوافذ المنبثقة لهذا الموقع وحاول مرة أخرى.',
    errOffline: 'لا يوجد اتصال بالإنترنت. تحقّق منه وحاول مرة أخرى.',
    errSignIn: (code) => `لم ينجح تسجيل الدخول${code ? ` (${code})` : ''}. حاول مرة أخرى.`,

    noGoalsToShare: 'أضف هدفًا أولًا، ثم عد إلى هنا لمشاركة أهدافك.',
    sharePreview: 'معاينة الصورة',
    chooseGoals: 'اختر الأهداف التي تريد مشاركتها',
    chooseOne: 'لم تختر أي هدف: الصورة ستبقيها سرًا.',
    secretTitle: (n, year) => `حددت ${arGoals(n)} لعام ${year}.`,
    secretLine: () => 'وسأبقيها سرًا حاليًا.',
    shareImage: 'شارك أهدافك',
    shareYours: 'اكتب أهدافك:',
    imageLook: 'ألوان الصورة',
    saveImage: 'احفظ الصورة',
    shareHint: 'على جوالك، زر المشاركة يفتح قائمة المشاركة: اختر X وستُرفق الصورة. أو احفظها وأضفها إلى منشورك بنفسك.',
    imageTitle: (year) => `أهدافي لعام ${year}`,
    shareCaption: (year, url) => `أهدافي لعام ${year} #ThenWhat_2027\n\nاكتب أهدافك: ${url}`,
    imageFooter: `للأيام الـ${arNum(364)} الأخرى`,

    backAccount: 'العودة إلى الحساب',
    toBeOpened: (date) => `تُفتح في ${date}`,
    yourLetter: 'رسالتك',
    letterPlaceholder: 'إلى نفسي،',
    draftSaved: 'المسودة محفوظة على هذا الجهاز',
    charsLeft: (n) => `الأحرف المتبقية: ${n}`,
    letterHelp: (date) => `بعد ختمها، لن تستطيع قراءتها حتى ${date}.`,
    sealLetter: 'اختم الرسالة',
    writeFirst: 'اكتب شيئًا أولًا.',
    sealOffline: 'أنت غير متصل. اتصل بالإنترنت لتختم رسالتك. مسودتك محفوظة.',
    sealTitle: 'هل تختم رسالتك؟',
    sealMessage: (date) => `لن تستطيع قراءتها حتى ${date}.`,
    sealing: 'جارٍ الختم...',
    alreadySealed: 'هذه الرسالة مختومة مسبقًا.',
    sealFailed: 'تعذّر ختم رسالتك. تحقّق من اتصالك وحاول مرة أخرى. مسودتك محفوظة.',
    sealed: 'مختومة',
    sealedOn: (date) => `خُتمت في ${date}`,
    opens: (date, when) => `تُفتح في ${date} · ${when}`,
    fromYou: (date) => `منك، ${date}`,
    openLetter: 'افتح الرسالة',
    opening: 'جارٍ الفتح...',
    openFailed: 'تعذّر فتح رسالتك. تحقّق من اتصالك وحاول مرة أخرى.',
    written: (date) => `كُتبت في ${date}`,
    noLetter: 'لم تكتب رسالة هذا العام.',
  },
};

// t('key') or t('key', ...values) for text with blanks to fill.
// Numbers are passed in already formatted with num(), except day counts for
// startsIn and inDays, which need the plain number to pick a plural.
export function t(key, ...args) {
  const value = STRINGS[getLang()][key] ?? STRINGS.en[key];
  return typeof value === 'function' ? value(...args) : value;
}

// A category's name in the current language. Your own categories are shown
// exactly as you typed them.
export const categoryLabel = (name) => STRINGS[getLang()].categories[name] || name;

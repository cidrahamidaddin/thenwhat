/*
  The privacy page (#/privacy): what the app keeps about you, in plain words.
  It opens whether or not you're signed in (main.js shows it in place of the
  sign-in screen), so people can read it before they sign up.

  If anything here changes (for example when public pages arrive), update
  this text and the date at the bottom, and tell people in the app first.
*/
import { appHeader, pageHeading } from '../components/header.js';
import { t, getLang, dateFull } from '../lib/i18n.js';

const LINKEDIN = 'https://www.linkedin.com/in/cidrahamidaddin/';
const UPDATED = new Date(2026, 11, 16); // December 16, 2026

const CONTENT = {
  en: `
    <p class="privacy-intro">Then What? is a small app made by one person, Cidra. Here's what it keeps about you, in plain words.</p>

    <h2>Saved to your account</h2>
    <ul>
      <li>Your name, email address and profile picture from Google, so you can sign in.</li>
      <li>Your goals: their progress, the dates you added and achieved them, and any categories you make.</li>
      <li>Your language and time zone. The time zone is only for sending reminders at the right hour.</li>
      <li>Your letter to future you. The app's security rules stop anyone, you included, from opening it before December 31, 2027.</li>
      <li>Your username and the photo you choose for your page, who you follow, and who follows you.</li>
    </ul>

    <h2>Kept on your phone only</h2>
    <ul>
      <li>Light or dark mode, and the draft of your letter before you seal it.</li>
      <li>Photos you use to add goals. They're read on your phone and never uploaded.</li>
    </ul>

    <h2>Who can see it</h2>
    <p>Anyone signed in to Then What? can find your username and page photo. Your goals (their titles, progress and dates) show on your page, unless you hide them or make your account private: then only people you accept see them. Everything else is only for you: your email, what you write in “Why it matters”, your letter, and who follows you. Your data is stored with Google Firebase. As the person running the app, Cidra can technically open the database to keep it working, but doesn't read people's goals or letters. Cidra pinky promises she won't look.</p>

    <h2>Blocking and reporting</h2>
    <p>You can block anyone from the ⋯ button on their page: they can't see your goals or follow you, and they aren't told. Who you block is only for you. You can also report an account; the report (the reason and what you write) goes only to Cidra, who reads it to keep the app safe. The person you report isn't told who sent it. Reports are kept even if either account is deleted.</p>

    <h2>What the app never does</h2>
    <p>No ads. No selling or sharing your data. No tracking or analytics.</p>

    <h2>Deleting your data</h2>
    <p>You can delete your account and everything in it at any time: open your account page and tap <strong>Delete account</strong>. It's removed for good straight away. Questions? <a href="${LINKEDIN}" target="_blank" rel="noopener">Message Cidra on LinkedIn</a>.</p>

    <h2>Changes</h2>
    <p>If any of this changes, the app will tell you before it happens.</p>`,

  ar: `
    <p class="privacy-intro">«وبعدين؟» تطبيق صغير صنعته سدرا. هذا ما يحفظه عنك، بكلمات بسيطة.</p>

    <h2>ما يُحفظ في حسابك</h2>
    <ul>
      <li>اسمك وبريدك الإلكتروني وصورتك من Google، لتتمكن من تسجيل الدخول.</li>
      <li>أهدافك: تقدمك فيها، وتاريخ إضافتها وتحقيقها، وأي فئات تضيفها.</li>
      <li>لغتك ومنطقتك الزمنية. المنطقة الزمنية فقط لإرسال التذكيرات في الوقت المناسب.</li>
      <li>رسالتك إلى نفسك في المستقبل. قواعد الأمان في التطبيق تمنع أي أحد، وأنت منهم، من فتحها قبل ٣١ ديسمبر ٢٠٢٧.</li>
      <li>اسم المستخدم والصورة التي تختارها لصفحتك، ومن تتابع، ومن يتابعك.</li>
    </ul>

    <h2>ما يبقى على جوالك فقط</h2>
    <ul>
      <li>الوضع الفاتح أو الداكن، ومسودة رسالتك قبل أن تختمها.</li>
      <li>الصور التي تستخدمها لإضافة أهدافك. تُقرأ على جوالك ولا تُرفع أبدًا.</li>
    </ul>

    <h2>من يستطيع رؤيتها</h2>
    <p>يستطيع أي شخص مسجّل في «وبعدين؟» أن يجد اسم المستخدم وصورة صفحتك. تظهر أهدافك (عناوينها وتقدمك فيها وتواريخها) في صفحتك، إلا إذا أخفيتها أو جعلت حسابك خاصًا: عندها لا يراها إلا من تقبلهم. وكل ما عدا ذلك لك وحدك: بريدك، وما تكتبه في «لماذا يهمّك»، ورسالتك، ومن يتابعك. بياناتك محفوظة لدى Google Firebase. بصفتها من تدير التطبيق، تستطيع سدرا تقنيًا فتح قاعدة البيانات لصيانتها، لكنها لا تقرأ أهداف الناس أو رسائلهم. سدرا تقول والله مابتشوف.</p>

    <h2>الحظر والإبلاغ</h2>
    <p>تستطيع حظر أي شخص من زر ⋯ في صفحته: لن يستطيع رؤية أهدافك أو متابعتك، ولن يُبلَّغ بذلك. ومن تحظره أمر يخصك وحدك. وتستطيع أيضًا الإبلاغ عن حساب؛ يصل البلاغ (السبب وما تكتبه) إلى سدرا وحدها، لتقرأه وتحافظ على أمان التطبيق. ولا يعرف الشخص الذي أبلغت عنه من أرسل البلاغ. تبقى البلاغات محفوظة حتى لو حُذف أحد الحسابين.</p>

    <h2>ما لا يفعله التطبيق أبدًا</h2>
    <p>لا إعلانات. لا بيع لبياناتك ولا مشاركتها. لا تتبّع ولا تحليلات.</p>

    <h2>حذف بياناتك</h2>
    <p>تستطيع حذف حسابك وكل ما فيه في أي وقت: افتح صفحة حسابك واضغط <strong>حذف الحساب</strong>. يُحذف نهائيًا في الحال. عندك سؤال؟ <a href="${LINKEDIN}" target="_blank" rel="noopener">راسل سدرا على LinkedIn</a>.</p>

    <h2>التغييرات</h2>
    <p>إذا تغيّر أي شيء من هذا، سيخبرك التطبيق قبل حدوثه.</p>`,
};

export function renderPrivacy({ signedIn = true } = {}) {
  const title = t('privacyTitle');
  return `
  ${appHeader({ title, back: signedIn ? '#/menu' : '#/', minimal: !signedIn })}
  <div class="screen privacy-screen">
    ${pageHeading(title)}
    <article class="card privacy">
      ${CONTENT[getLang()] || CONTENT.en}
      <p class="meta privacy-updated">${t('privacyUpdated', dateFull(UPDATED))}</p>
    </article>
  </div>`;
}

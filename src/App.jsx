import { useEffect, useRef, useState } from "react";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from "firebase/auth";
import {
  articleText,
  detailText,
  films,
  legends,
  presidents,
  q,
  timeline,
  timelineTranslations,
} from "./data.js";
import { timelineExpansions } from "./historyExpansions.js";
import leaderProfiles from "./leaderProfiles.json";
import legendProfiles from "./legendProfiles.json";
import contentTranslations from "./contentTranslations/index.js";
import chineseLocaleData from "./chineseLocaleData.json";
import fullLocaleContent from "./fullLocaleContent.json";
import { auth, firebaseConfigured } from "./firebase.js";
import { uploadProfileImage } from "./profileImages.js";
import { authErrorMessage } from "./authErrorMessage.js";
import translations from "./translations.json";

const languageNames = {
  en: "English",
  zh: "中文（简体）",
  it: "Italiano",
  es: "Español",
  fr: "Français",
  pt: "Português",
};
const translationLanguageCodes = { zh: "zh-CN" };
const filmTitleKeys = [
  "films.independence",
  "films.civilWar",
  "films.ebola",
  "films.covid",
];
const presidentTranslationIndexes = {
  "Sir Milton Margai": 0,
  "Sir Albert Margai": 1,
  "Siaka Stevens": 2,
  "Joseph Saidu Momoh": 3,
  "Valentine Strasser": 4,
  "Ahmad Tejan Kabbah": 5,
  "Ernest Bai Koroma": 6,
  "Julius Maada Bio": 7,
};
const translatedTimelineYears = {
  "1942": 0,
  "1951": 1,
  "1961": 2,
  "1971": 3,
  "1991": 4,
  "1999": 5,
  "2002": 6,
  "2014–2016": 7,
  "2018": 8,
  "2020s": 9,
  "2026": 10,
};
const sierraLeoneFlagColors = [
  {
    accent: "#1eb53a",
    contrast: "#102018",
    page: "#e7f3e8",
    hero: "#d8ebdc",
    panel: "#144e2c",
    card: "#1e5834",
    border: "#397850",
  },
  {
    accent: "#ffffff",
    contrast: "#000000",
    page: "#f1f3f2",
    hero: "#ffffff",
    panel: "#182635",
    card: "#243444",
    border: "#46586d",
  },
  {
    accent: "#0072c6",
    contrast: "#ffffff",
    page: "#e7f2fb",
    hero: "#d7e8f6",
    panel: "#104a76",
    card: "#1a3e5e",
    border: "#38678e",
  },
];
function translate(language, key, values = {}) {
  const template = translations[language]?.[key] || translations.en[key] || key;
  return Object.entries(values).reduce(
    (text, [name, value]) => text.replaceAll(`{${name}}`, String(value)),
    template,
  );
}
const voiceLanguages = {
  en: "en-US",
  zh: "zh-CN",
  it: "it-IT",
  es: "es-ES",
  fr: "fr-FR",
  pt: "pt-PT",
};
const fullContentTranslations = {
  ...contentTranslations,
  ...fullLocaleContent,
  zh: chineseLocaleData,
};
const years = Array.from({ length: 2026 - 1942 + 1 }, (_, index) => 1942 + index);

function entryMatchesYear(label, year) {
  if (label === "2020s") return year >= 2020 && year <= 2029;
  return [...label.matchAll(/(\d{4})(?:\s*[–-]\s*(\d{4}))?/g)].some(
    (range) => year >= Number(range[1]) && year <= Number(range[2] || range[1]),
  );
}

function timelineCopy(entry, index, language) {
  const fullTranslation = fullContentTranslations[language]?.timeline?.[index];
  if (fullTranslation) return fullTranslation;
  const yearTranslation = translatedTimelineYears[entry[0]];
  const translation = timelineTranslations[language];
  return {
    title: translation?.[yearTranslation * 2] || entry[1],
    description: translation?.[yearTranslation * 2 + 1] || entry[2],
  };
}

function App() {
  const [page, setPage] = useState("home");
  const [language, setLanguage] = useState("en");
  const [authUser, setAuthUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState(null);
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [profileImageFile, setProfileImageFile] = useState(null);
  const [profileImagePreview, setProfileImagePreview] = useState("");
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState(null);
  const [appInstalled, setAppInstalled] = useState(false);
  const [installHelp, setInstallHelp] = useState(null);
  const [flagColorIndex, setFlagColorIndex] = useState(0);
  const [autoFlagColors, setAutoFlagColors] = useState(
    () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [readYear, setReadYear] = useState("all");
  const [expandedTimelineEntries, setExpandedTimelineEntries] = useState({});
  const [timelineYear, setTimelineYear] = useState("all");
  const [timelineTopic, setTimelineTopic] = useState("");
  const [quizLevel, setQuizLevel] = useState("easy");
  const [questionIndex, setQuestionIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [answer, setAnswer] = useState(null);
  const [unlockedLevel, setUnlockedLevel] = useState(() => {
    const saved = Number(window.localStorage.getItem("historyChallengeUnlocked") || 1);
    return Math.max(1, Math.min(3, saved));
  });
  const [sourceText, setSourceText] = useState("");
  const [sourceLanguage, setSourceLanguage] = useState("auto");
  const [targetLanguage, setTargetLanguage] = useState("en");
  const [translatedText, setTranslatedText] = useState("");
  const [translationError, setTranslationError] = useState("");
  const [translationLoading, setTranslationLoading] = useState(false);
  const [speechTarget, setSpeechTarget] = useState(null);
  const [speechError, setSpeechError] = useState("");
  const translationRequestId = useRef(0);
  const translationAbortController = useRef(null);
  const speechRequestId = useRef(0);
  const installButtonRef = useRef(null);
  const installHelpCloseRef = useRef(null);
  const installDialogWasOpen = useRef(false);

  useEffect(() => {
    window.localStorage.setItem("historyChallengeUnlocked", String(unlockedLevel));
  }, [unlockedLevel]);

  useEffect(() => {
    const handleBeforeInstallPrompt = (event) => {
      event.preventDefault();
      setDeferredInstallPrompt(event);
    };
    const handleAppInstalled = () => {
      setAppInstalled(true);
      setDeferredInstallPrompt(null);
      setInstallHelp(null);
    };

    setAppInstalled(
      window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true,
    );
    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  useEffect(() => {
    if (!installHelp) return undefined;
    const handleInstallDialogKeyDown = (event) => {
      if (event.key === "Escape") setInstallHelp(null);
    };
    window.addEventListener("keydown", handleInstallDialogKeyDown);
    return () => window.removeEventListener("keydown", handleInstallDialogKeyDown);
  }, [installHelp]);

  useEffect(() => {
    if (installHelp) {
      installDialogWasOpen.current = true;
      installHelpCloseRef.current?.focus();
    } else if (installDialogWasOpen.current) {
      installButtonRef.current?.focus();
      installDialogWasOpen.current = false;
    }
  }, [installHelp]);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => () => {
    translationRequestId.current += 1;
    translationAbortController.current?.abort();
    speechRequestId.current += 1;
    window.speechSynthesis?.cancel();
  }, []);

  useEffect(() => {
    if (!profileImageFile) {
      setProfileImagePreview("");
      return undefined;
    }
    const preview = URL.createObjectURL(profileImageFile);
    setProfileImagePreview(preview);
    return () => URL.revokeObjectURL(preview);
  }, [profileImageFile]);

  useEffect(() => {
    if (!auth) {
      setAuthLoading(false);
      return undefined;
    }
    return onAuthStateChanged(
      auth,
      (user) => {
        setAuthUser(user);
        setAuthLoading(false);
      },
      (error) => {
        setAuthError(authErrorMessage(error, t));
        setAuthLoading(false);
      },
    );
  }, []);

  useEffect(() => {
    if (!autoFlagColors) return undefined;
    const timer = window.setInterval(() => {
      setFlagColorIndex((current) => (current + 1) % sierraLeoneFlagColors.length);
    }, 2400);
    return () => window.clearInterval(timer);
  }, [autoFlagColors]);

  useEffect(() => {
    const root = document.documentElement;
    const colors = sierraLeoneFlagColors[flagColorIndex];
    root.style.setProperty("--flag-accent", colors.accent);
    root.style.setProperty("--flag-contrast", colors.contrast);
    root.style.setProperty("--flag-page", colors.page);
    root.style.setProperty("--flag-hero", colors.hero);
    root.style.setProperty("--flag-panel", colors.panel);
    root.style.setProperty("--flag-card", colors.card);
    root.style.setProperty("--flag-border", colors.border);
  }, [flagColorIndex]);

  useEffect(
    () => () => {
      document.documentElement.style.removeProperty("--flag-accent");
      document.documentElement.style.removeProperty("--flag-contrast");
      document.documentElement.style.removeProperty("--flag-page");
      document.documentElement.style.removeProperty("--flag-hero");
      document.documentElement.style.removeProperty("--flag-panel");
      document.documentElement.style.removeProperty("--flag-card");
      document.documentElement.style.removeProperty("--flag-border");
    },
    [],
  );

  const content = detailText[language] || fullContentTranslations[language]?.detailText || detailText.en;
  const article = articleText[language] || fullContentTranslations[language]?.articleText || articleText.en;
  const t = (key, values) => translate(language, key, values);
  async function installApp() {
    if (appInstalled) return;
    if (!deferredInstallPrompt) {
      const isIos = /iPad|iPhone|iPod/.test(window.navigator.userAgent) ||
        (window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1);
      setInstallHelp(t(isIos ? "header.installIosInstructions" : "header.installBrowserInstructions"));
      return;
    }

    const prompt = deferredInstallPrompt;
    setDeferredInstallPrompt(null);
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      if (choice.outcome === "accepted") setAppInstalled(true);
    } catch (error) {
      console.error("Could not open the app install prompt.", error);
      setInstallHelp(t("header.installFailed"));
    }
  }

  async function submitAuth(event) {
    event.preventDefault();
    setAuthError("");
    setAuthBusy(true);
    try {
      if (!auth || !firebaseConfigured) throw new Error(t("auth.setupRequired"));
      if (authMode === "register") {
        const credential = await createUserWithEmailAndPassword(
          auth,
          authEmail.trim(),
          authPassword,
        );
        setAuthUser(credential.user);
        setAuthPassword("");
        setProfileImageFile(null);
        setAuthMode(null);
        setPage("account");
        if (profileImageFile) {
          try {
            const photoURL = await uploadProfileImage(credential.user, profileImageFile);
            await updateProfile(credential.user, { photoURL });
            setAuthUser({ ...credential.user, photoURL });
          } catch (error) {
            setAuthError(t("auth.imageUploadFailed", { error: error.message }));
          }
        }
      } else {
        const credential = await signInWithEmailAndPassword(
          auth,
          authEmail.trim(),
          authPassword,
        );
        setAuthUser(credential.user);
        setAuthPassword("");
        setAuthMode(null);
        setPage("account");
      }
    } catch (error) {
      setAuthError(authErrorMessage(error, t));
    } finally {
      setAuthBusy(false);
    }
  }

  async function signOutUser() {
    setAuthError("");
    try {
      if (!auth) return;
      await signOut(auth);
      setAuthPassword("");
      setProfileImageFile(null);
    } catch (error) {
      setAuthError(authErrorMessage(error, t));
    }
  }

  function handleProfileImageChange(event) {
    const file = event.target.files?.[0] || null;
    if (file && file.size > 2 * 1024 * 1024) {
      setAuthError(t("auth.imageTooLarge"));
      setProfileImageFile(null);
      event.target.value = "";
      return;
    }
    setAuthError("");
    setProfileImageFile(file);
  }

  const quizQuestions = q
    .map((item, index) => {
      const localized = fullContentTranslations[language]?.quiz?.[index];
      return localized ? [localized.question, ...localized.options, item[5], item[6]] : item;
    })
    .filter((item) => item[6] === quizLevel)
    .slice(0, 25);
  const currentQuestion = quizQuestions[questionIndex];
  const levelNumber = { easy: 1, medium: 2, hard: 3 }[quizLevel];
  const normalizedTopic = timelineTopic.trim().toLocaleLowerCase();
  const filteredTimeline = timeline
    .map((entry, index) => ({
      entry,
      index,
      copy: timelineCopy(entry, index, language),
      expansion:
        fullContentTranslations[language]?.timelineExpansions?.[entry[1]] ||
        timelineExpansions[entry[1]],
    }))
    .filter(({ entry, copy, expansion }) => {
      const matchesYear =
        timelineYear === "all" || entryMatchesYear(entry[0], Number(timelineYear));
      const searchableText = `${entry[0]} ${copy.title} ${copy.description} ${expansion || ""}`
        .toLocaleLowerCase();
      return matchesYear && (!normalizedTopic || searchableText.includes(normalizedTopic));
    });

  function navigate(nextPage) {
    stopTranslationSpeech();
    if (nextPage !== "translate") cancelTranslationRequest();
    setPage(nextPage);
  }

  function stopTranslationSpeech() {
    speechRequestId.current += 1;
    window.speechSynthesis?.cancel();
    setSpeechTarget(null);
  }

  function cancelTranslationRequest() {
    translationRequestId.current += 1;
    translationAbortController.current?.abort();
    translationAbortController.current = null;
    setTranslationLoading(false);
  }

  function clearTranslation() {
    cancelTranslationRequest();
    setTranslatedText("");
    setTranslationError("");
  }

  async function translateSourceText() {
    const text = sourceText.trim();
    if (!text || translationLoading) return;

    cancelTranslationRequest();
    const requestId = translationRequestId.current;
    const controller = new AbortController();
    translationAbortController.current = controller;
    setTranslationError("");
    setTranslatedText("");
    setTranslationLoading(true);

    const sourceCode = sourceLanguage === "auto"
      ? "autodetect"
      : translationLanguageCodes[sourceLanguage] || sourceLanguage;
    const targetCode = translationLanguageCodes[targetLanguage] || targetLanguage;

    try {
      const response = await fetch(
        `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(`${sourceCode}|${targetCode}`)}`,
        { signal: controller.signal },
      );
      if (!response.ok) throw new Error(t("translate.requestFailed"));
      const result = await response.json();
      if (Number(result?.responseStatus) !== 200) {
        throw new Error(t("translate.requestFailed"));
      }
      const translated = result?.responseData?.translatedText?.trim();
      if (!translated) throw new Error(t("translate.noResult"));
      if (requestId === translationRequestId.current) setTranslatedText(translated);
    } catch (error) {
      if (error?.name !== "AbortError" && requestId === translationRequestId.current) {
        setTranslationError(error?.message || t("translate.requestFailed"));
      }
    } finally {
      if (requestId === translationRequestId.current) {
        translationAbortController.current = null;
        setTranslationLoading(false);
      }
    }
  }

  function readTranslationAloud(target, text, languageCode) {
    if (!text.trim()) return;
    if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
      setSpeechError(t("translate.audioFailed"));
      return;
    }

    setSpeechError("");
    const requestId = ++speechRequestId.current;
    window.speechSynthesis.cancel();
    if (speechTarget === target) {
      setSpeechTarget(null);
      return;
    }

    const utterance = new SpeechSynthesisUtterance(text.trim());
    const voiceLanguage = languageCode === "auto"
      ? ""
      : voiceLanguages[languageCode] || languageCode;
    if (voiceLanguage) {
      utterance.lang = voiceLanguage;
      const matchingVoice = window.speechSynthesis.getVoices()
        .find((voice) => voice.lang.toLowerCase().startsWith(voiceLanguage.toLowerCase()));
      if (matchingVoice) utterance.voice = matchingVoice;
    }
    utterance.onend = () => {
      if (speechRequestId.current === requestId) setSpeechTarget(null);
    };
    utterance.onerror = (event) => {
      if (speechRequestId.current !== requestId) return;
      setSpeechTarget(null);
      setSpeechError(event.error || t("translate.audioFailed"));
    };

    try {
      setSpeechTarget(target);
      window.speechSynthesis.speak(utterance);
    } catch (error) {
      if (speechRequestId.current !== requestId) return;
      setSpeechTarget(null);
      setSpeechError(error?.message || t("translate.audioFailed"));
    }
  }

  function openGoogleTranslation() {
    const text = sourceText.trim();
    if (!text) return;
    const sourceCode = translationLanguageCodes[sourceLanguage] || sourceLanguage;
    const targetCode = translationLanguageCodes[targetLanguage] || targetLanguage;
    const url = `https://translate.google.com/?sl=${encodeURIComponent(sourceCode)}&tl=${encodeURIComponent(targetCode)}&text=${encodeURIComponent(text)}&op=translate`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  function changeQuizLevel(nextLevel) {
    setQuizLevel(nextLevel);
    setQuestionIndex(0);
    setScore(0);
    setAnswer(null);
  }

  function submitAnswer(choiceIndex) {
    if (answer !== null || !currentQuestion) return;
    setAnswer(choiceIndex);
    if (choiceIndex === currentQuestion[5]) setScore((current) => current + 1);
  }

  function nextQuestion() {
    if (
      questionIndex === quizQuestions.length - 1 &&
      score + (answer === currentQuestion[5] ? 1 : 0) >= 20
    ) {
      setUnlockedLevel((current) => Math.max(current, Math.min(3, levelNumber + 1)));
    }
    setQuestionIndex((current) => current + 1);
    setAnswer(null);
  }

  function resetQuiz() {
    setQuestionIndex(0);
    setScore(0);
    setAnswer(null);
  }

  function readPage() {
    if (!("speechSynthesis" in window)) {
      window.alert(t("reader.unsupported"));
      return;
    }

    window.speechSynthesis.cancel();
    let text;
    if (readYear !== "all") {
      const selectedYear = Number(readYear);
      const matchingEntries = timeline
        .map((entry, index) => ({ entry, copy: timelineCopy(entry, index, language) }))
        .filter(({ entry }) => entryMatchesYear(entry[0], selectedYear));
      if (matchingEntries.length === 0) {
        window.alert(t("reader.noEntry", { year: readYear }));
        return;
      }
      text = matchingEntries
        .map(({ entry, copy }) => `${entry[0]}. ${copy.title}. ${copy.description}`)
        .join(". ");
      if (page !== "timeline") setPage("timeline");
    } else {
      text = document.querySelector("main")?.innerText || "";
    }

    speakTextAloud(text);
  }

  function speakTextAloud(text) {
    if (!("speechSynthesis" in window)) {
      window.alert(t("reader.unsupported"));
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const voiceLanguage = voiceLanguages[language] || language;
    utterance.lang = voiceLanguage;
    const matchingVoice = window.speechSynthesis
      .getVoices()
      .find((voice) => voice.lang.toLowerCase().startsWith(voiceLanguage.toLowerCase()));
    if (matchingVoice) utterance.voice = matchingVoice;
    window.speechSynthesis.speak(utterance);
  }

  function readTimelineEntry(entry, copy, expansion) {
    speakTextAloud(`${entry[0]}. ${copy.title}. ${copy.description}. ${expansion}`);
  }

  function renderHome() {
    return (
      <>
        <section className="hero">
          <div className="hero-copy">
            <span className="hero-eyebrow">{t("home.eyebrow")}</span>
            <h2>{t("home.title")}</h2>
            <p>{t("home.description")}</p>
            <button onClick={() => navigate("timeline")}>{t("home.begin")} →</button>
          </div>
        </section>
        <div className="cards">
          <div className="card"><h3>{t("home.timelineTitle")}</h3><p>{t("home.timelineDescription")}</p><button onClick={() => navigate("timeline")}>{t("home.explore")}</button></div>
          <div className="card"><h3>{t("home.legendsTitle")}</h3><p>{t("home.legendsDescription")}</p><button onClick={() => navigate("legends")}>{t("home.meetPeople")}</button></div>
          <div className="card"><h3>{t("home.presidentsTitle")}</h3><p>{t("home.presidentsDescription")}</p><button onClick={() => navigate("presidents")}>{t("home.viewPresidents")}</button></div>
          <div className="card"><h3>{t("home.filmsTitle")}</h3><p>{t("home.filmsDescription")}</p><button onClick={() => navigate("films")}>{t("home.browseFilms")}</button></div>
          <div className="card"><h3>{t("home.quizTitle")}</h3><p>{t("home.quizDescription")}</p><button onClick={() => navigate("quiz")}>{t("home.startQuiz")}</button></div>
        </div>
      </>
    );
  }

  function renderTranslator() {
    const sourceOptions = [["auto", t("translate.detect")], ...Object.entries(languageNames)];
    return (
      <section className="card translator-panel">
        <h2>{t("translate.title")}</h2>
        <p>{t("translate.description")}</p>
        <div className="translator-languages">
          <label htmlFor="translation-source-language">
            {t("translate.sourceLanguage")}
            <select
              id="translation-source-language"
              value={sourceLanguage}
              onChange={(event) => {
                stopTranslationSpeech();
                clearTranslation();
                setSpeechError("");
                setSourceLanguage(event.target.value);
              }}
            >
              {sourceOptions.map(([code, name]) => (
                <option value={code} key={code}>{name}</option>
              ))}
            </select>
          </label>
          <label htmlFor="translation-target-language">
            {t("translate.targetLanguage")}
            <select
              id="translation-target-language"
              value={targetLanguage}
              onChange={(event) => {
                stopTranslationSpeech();
                clearTranslation();
                setSpeechError("");
                setTargetLanguage(event.target.value);
              }}
            >
              {Object.entries(languageNames).map(([code, name]) => (
                <option value={code} key={code}>{name}</option>
              ))}
            </select>
          </label>
        </div>
        <label className="translator-source-label" htmlFor="translation-source-text">
          {t("translate.sourceLanguage")}
          <textarea
            id="translation-source-text"
            value={sourceText}
            onChange={(event) => {
              stopTranslationSpeech();
              clearTranslation();
              setSpeechError("");
              setSourceText(event.target.value);
            }}
            placeholder={t("translate.placeholder")}
            rows={6}
          />
        </label>
        <div className="translator-actions">
          <button
            type="button"
            disabled={!sourceText.trim()}
            onClick={() => readTranslationAloud("source", sourceText, sourceLanguage)}
          >
            {speechTarget === "source" ? t("translate.stopAudio") : t("translate.listenSource")}
          </button>
          <button
            className="translator-submit"
            type="button"
            disabled={!sourceText.trim() || translationLoading}
            onClick={translateSourceText}
          >
            {translationLoading ? t("translate.loading") : t("translate.action")}
          </button>
        </div>
        {speechError ? <p className="translator-error" role="alert">{speechError}</p> : null}
        {translationError ? (
          <div className="translator-result" role="alert">
            <p className="translator-error">{translationError}</p>
            <button type="button" onClick={openGoogleTranslation}>
              {t("translate.fallback")}
            </button>
          </div>
        ) : null}
        {translatedText ? (
          <section className="translator-result" aria-live="polite">
            <h3>{t("translate.result")}</h3>
            <p className="translated-copy">{translatedText}</p>
            <button
              type="button"
              onClick={() => readTranslationAloud("result", translatedText, targetLanguage)}
            >
              {speechTarget === "result" ? t("translate.stopAudio") : t("translate.listenResult")}
            </button>
          </section>
        ) : null}
      </section>
    );
  }

  function renderTimeline() {
    return (
      <>
        <h2>{t("section.timelineTitle")}</h2>
        <p className="muted">{t("section.timelineNote")}</p>
        <div className="timeline-filters">
          <label>
            {t("timeline.filterYear")}
            <select value={timelineYear} onChange={(event) => setTimelineYear(event.target.value)}>
              <option value="all">{t("timeline.allYears")}</option>
              {years.map((year) => <option value={year} key={year}>{year}</option>)}
            </select>
          </label>
          <label>
            {t("timeline.filterTopic")}
            <input
              type="search"
              value={timelineTopic}
              onChange={(event) => setTimelineTopic(event.target.value)}
              placeholder={t("timeline.topicPlaceholder")}
            />
          </label>
        </div>
        <p className="timeline-result-count" aria-live="polite">
          {t("timeline.results", { count: filteredTimeline.length })}
        </p>
        <div className="timeline">
          {filteredTimeline.length ? filteredTimeline.map(({ entry, index, copy, expansion }) => {
            const entryKey = `${entry[0]}-${index}`;
            const expansionId = `timeline-expansion-${index}`;
            const isExpanded = Boolean(expandedTimelineEntries[entryKey]);
            return (
              <article key={entryKey}>
                <span className="tag">{entry[0]}</span>
                <h3>{copy.title}</h3>
                <p>{copy.description}</p>
                {expansion ? (
                  <>
                    <button
                      className="timeline-read-more"
                      type="button"
                      aria-expanded={isExpanded}
                      aria-controls={expansionId}
                      onClick={() => setExpandedTimelineEntries((current) => ({
                        ...current,
                        [entryKey]: !current[entryKey],
                      }))}
                    >
                      {t(isExpanded ? "timeline.readLess" : "timeline.readMore")}
                    </button>
                    <div className="timeline-expanded-content" id={expansionId} hidden={!isExpanded}>
                      {expansion.split(/\n\s*\n/).map((paragraph, paragraphIndex) => (
                        <p key={paragraphIndex}>{paragraph}</p>
                      ))}
                      <button
                        className="timeline-read-aloud"
                        type="button"
                        onClick={() => readTimelineEntry(entry, copy, expansion)}
                      >
                        {t("timeline.readAloud")}
                      </button>
                    </div>
                  </>
                ) : null}
              </article>
            );
          }) : <p className="timeline-empty">{t("timeline.noResults")}</p>}
        </div>
      </>
    );
  }

  function renderLegends() {
    return (
      <>
        <h2>{t("section.peopleTitle")}</h2>
        <p>{t("section.peopleNote")}</p>
        <div className="cards">
          {legends.map((legend, index) => (
            <div className="card" key={legend[0]}>
              {legend[2] ? (
                <img
                  src={legend[2]}
                  alt={`${t("legends.archiveImage")}: ${legend[0]}`}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  onError={(event) => {
                    event.currentTarget.replaceWith(
                      Object.assign(document.createElement("div"), {
                        className: "portrait-unavailable",
                        textContent: t("legends.unavailable"),
                      }),
                    );
                  }}
                />
              ) : (
                <div className="portrait-unavailable">
                  {legend[0].split(" ").map((part) => part[0]).join("")}
                  <small>{t("legends.unavailable")}</small>
                </div>
              )}
              <h3>{legend[0]}</h3>
              <p>{content.legend[index]}</p>
              <small className="muted">{legend[2] ? t("legends.archiveImage") : t("legends.archiveReview")}</small>
              <details className="legend-profile">
                <summary>{t("legends.readProfile")}</summary>
                <p>{fullContentTranslations[language]?.legendProfiles?.[legend[0]] || legendProfiles[legend[0]]}</p>
              </details>
            </div>
          ))}
        </div>
      </>
    );
  }

  function renderPresidents() {
    return (
      <>
        <h2>{t("section.presidentsTitle")}</h2>
        <div className="cards">
          {presidents.map((president, index) => {
            const portrait = president[3];
            const unavailableLabel = t("legends.unavailable");
            const initials = president[0].replace(/^Sir /, "").split(" ").map((part) => part[0]).join("");

            return (
              <div className="card" key={president[0]}>
                {portrait ? (
                  <div className="president-visual">
                    <img
                      src={portrait.src}
                      alt={`${president[0]} portrait`}
                      loading="lazy"
                      onError={(event) => {
                        const fallback = document.createElement("div");
                        fallback.className = "portrait-unavailable president-portrait-fallback";
                        fallback.setAttribute("role", "img");
                        fallback.setAttribute("aria-label", `${president[0]}: ${unavailableLabel}`);
                        const initialsElement = document.createElement("span");
                        initialsElement.textContent = initials;
                        const label = document.createElement("small");
                        label.textContent = unavailableLabel;
                        fallback.append(initialsElement, label);
                        event.currentTarget.closest(".president-visual").replaceWith(fallback);
                      }}
                    />
                    <small className="president-photo-credit">
                      <a href={portrait.sourceUrl} target="_blank" rel="noopener noreferrer">{portrait.credit}</a>
                      {" · "}
                      {portrait.licenseUrl ? (
                        <a href={portrait.licenseUrl} target="_blank" rel="noopener noreferrer">{portrait.license}</a>
                      ) : portrait.license}
                    </small>
                  </div>
                ) : (
                  <div className="portrait-unavailable president-portrait-fallback" role="img" aria-label={`${president[0]}: ${unavailableLabel}`}>
                    {initials}
                    <small>{unavailableLabel}</small>
                  </div>
                )}
                <div className="tag">{fullContentTranslations[language]?.presidentRoles?.[index] || president[1]}</div>
                <h3>{president[0]}</h3>
                <p>{content.pres[presidentTranslationIndexes[president[0]]] || fullContentTranslations[language]?.leaderSummaries?.[index] || president[2]}</p>
                <details className="leader-profile">
                  <summary>{t("leaders.readProfile")}</summary>
                  <p>{fullContentTranslations[language]?.leaderProfiles?.[president[0]] || leaderProfiles[president[0]]}</p>
                </details>
              </div>
            );
          })}
        </div>
        <p className="muted">{article.incomplete}</p>
      </>
    );
  }

  function renderFilms() {
    return (
      <>
        <h2>{t("section.filmsTitle")}</h2>
        <div className="cards">
          {films.map((film, index) => (
            <div className="card" key={film[0]}>
              <h3>{t(filmTitleKeys[index])}</h3>
              <p>{content.film[index]}</p>
              <a href={film[2]} target="_blank" rel="noopener noreferrer">
                <button type="button">{t("films.watch")}</button>
              </a>
            </div>
          ))}
        </div>
        <p>{t("section.filmsNote")}</p>
      </>
    );
  }

  function renderQuiz() {
    const completed = questionIndex >= quizQuestions.length;
    const passed = completed && score >= 20;
    const nextLevel = quizLevel === "easy" ? "medium" : "hard";

    return (
      <section className="card quizbox">
        <h2>{t("quiz.title")}</h2>
        <div className="controls">
          <label>
            {t("quiz.level")}{" "}
            <select value={quizLevel} onChange={(event) => changeQuizLevel(event.target.value)}>
              <option value="easy">{t("quiz.easy")}</option>
              <option value="medium" disabled={unlockedLevel < 2}>{t("quiz.medium")} {unlockedLevel < 2 ? "🔒" : ""}</option>
              <option value="hard" disabled={unlockedLevel < 3}>{t("quiz.hard")} {unlockedLevel < 3 ? "🔒" : ""}</option>
            </select>
          </label>
          <span className="tag">{t("quiz.summary")}</span>
        </div>
        {completed ? (
          <>
            <h3>{passed ? t("quiz.passed") : t("quiz.notPassed")}</h3>
            <p>{t("quiz.score", { score, total: quizQuestions.length })}</p>
            <p className="muted">{passed ? t("quiz.enoughCorrect") : t("quiz.passRequirement")}</p>
            {passed && quizLevel !== "hard" && (
              <button onClick={() => changeQuizLevel(nextLevel)}>{t("quiz.unlock", { level: t(`quiz.${nextLevel}`).toLowerCase() })}</button>
            )}
            {passed && quizLevel === "hard" && <p className="tag">{t("quiz.completed")}</p>}
            <button onClick={resetQuiz}>{t("quiz.tryAgain")}</button>
          </>
        ) : currentQuestion ? (
          <>
            <p className="muted">{t("quiz.questionProgress", { question: questionIndex + 1, total: quizQuestions.length, score })}</p>
            <div className="progress"><span style={{ width: `${(questionIndex / quizQuestions.length) * 100}%` }} /></div>
            <h3>{currentQuestion[0]}</h3>
            <div className="answers">
              {currentQuestion.slice(1, 5).map((choice, index) => {
                const answerClass = answer === null
                  ? ""
                  : index === currentQuestion[5]
                    ? "correct"
                    : index === answer
                      ? "wrong"
                      : "";
                return (
                  <button
                    className={answerClass}
                    key={choice}
                    onClick={() => submitAnswer(index)}
                    disabled={answer !== null}
                  >
                    {["A", "B", "C", "D"][index]}. {choice}
                  </button>
                );
              })}
            </div>
            {answer !== null && (
              <>
                <p id="feedback">
                  {answer === currentQuestion[5]
                    ? t("quiz.correct")
                    : t("quiz.incorrect", { answer: currentQuestion[currentQuestion[5] + 1] })}
                </p>
                <button id="next" onClick={nextQuestion}>{t("quiz.next")}</button>
              </>
            )}
          </>
        ) : null}
      </section>
    );
  }

  function renderAccount() {
    if (authLoading) {
      return <section className="card"><p>{t("auth.pending")}</p></section>;
    }
    if (!firebaseConfigured) {
      return (
        <section className="card">
          <h2>{t("account.title")}</h2>
          <p role="status">{t("auth.setupRequired")}</p>
        </section>
      );
    }
    if (!authUser) {
      return (
        <section className="card">
          <h2>{t("account.title")}</h2>
          <p>{t("account.loginRequired")}</p>
          <div className="auth-actions">
            <button type="button" onClick={() => { setAuthError(""); setAuthMode("login"); }}>
              {t("auth.login")}
            </button>
            <button type="button" onClick={() => { setAuthError(""); setAuthMode("register"); }}>
              {t("auth.register")}
            </button>
          </div>
        </section>
      );
    }
    return (
      <section className="card">
        <h2>{t("account.title")}</h2>
        <p>{t("account.welcome", { email: authUser.email })}</p>
        <p>{t("account.created", {
          date: authUser.metadata?.creationTime
            ? new Date(authUser.metadata.creationTime).toLocaleString()
            : "",
        })}</p>
        <button type="button" onClick={signOutUser}>{t("auth.logout")}</button>
      </section>
    );
  }

  const pageContent = {
    home: renderHome,
    about: renderHome,
    timeline: renderTimeline,
    legends: renderLegends,
    presidents: renderPresidents,
    films: renderFilms,
    quiz: renderQuiz,
    translate: renderTranslator,
    account: renderAccount,
  }[page]();

  return (
    <>
      <header className="site-header">
        <div className="site-header-inner">
          <div className="brand-row">
            <div className="brand-lockup">
              <span className="sierra-flag" role="img" aria-label={t("header.flagAlt")}>
                <span />
                <span />
                <span />
              </span>
              <span className="brand-label">Sierra Leone <span>Stories &amp; History</span></span>
            </div>
            <button
              className="install-button"
              type="button"
              ref={installButtonRef}
              onClick={installApp}
              disabled={appInstalled}
            >
              {appInstalled ? t("header.appInstalled") : t("header.installApp")}
            </button>
          </div>
          <div className="utility-row">
            <button
              className={`account-button${page === "account" ? " active" : ""}`}
              type="button"
              aria-current={page === "account" ? "page" : undefined}
              onClick={() => navigate("account")}
            >
              {authUser?.photoURL ? (
                <img className="header-avatar" src={authUser.photoURL} alt="" />
              ) : (
                <span className="account-avatar" aria-hidden="true">
                  {(authUser?.displayName || authUser?.email || "A").charAt(0).toUpperCase()}
                </span>
              )}
              <span>Account</span>
            </button>
            <label className="language-selector">
              <span className="sr-only">{t("language.label")}</span>
              <select id="language" value={language} onChange={(event) => setLanguage(event.target.value)}>
                {Object.entries(languageNames).map(([code, name]) => <option value={code} key={code}>{name}</option>)}
              </select>
            </label>
          </div>
          <nav className="primary-nav" aria-label="Main navigation">
            {[
              ["home", "nav.home"],
              ["timeline", "nav.timeline"],
              ["about", "nav.about"],
              ["legends", "nav.legends"],
              ["presidents", "nav.presidents"],
              ["films", "nav.films"],
              ["quiz", "nav.quiz"],
              ["translate", "nav.translate"],
            ].map(([id, labelKey]) => (
              <button
                className={page === id ? "active" : ""}
                type="button"
                key={id}
                aria-current={page === id ? "page" : undefined}
                onClick={() => navigate(id)}
              >
                {t(labelKey)}
              </button>
            ))}
          </nav>
          <details className="header-menu">
            <summary>{t("header.moreOptions")}</summary>
            <div className="header-menu-card">
              <div className="flag-theme-controls">
                <span className="sierra-flag" role="img" aria-label={t("header.flagAlt")}>
                  <span />
                  <span />
                  <span />
                </span>
                <button
                  className="flag-theme-toggle"
                  type="button"
                  aria-pressed={autoFlagColors}
                  onClick={() => setAutoFlagColors((current) => !current)}
                >
                  {t(autoFlagColors ? "theme.pause" : "theme.resume")}
                </button>
              </div>
          <div className="auth-area">
            <div className="account-controls">
              {authLoading ? (
                <span>{t("auth.pending")}</span>
              ) : authUser ? (
                <>
                  {authUser.photoURL ? (
                    <img className="header-avatar" src={authUser.photoURL} alt="" />
                  ) : null}
                  <span>{t("auth.signedIn", { email: authUser.email || "" })}</span>
                  <button type="button" onClick={signOutUser}>{t("auth.logout")}</button>
                </>
              ) : !firebaseConfigured ? (
                <span role="status">{t("auth.setupRequired")}</span>
              ) : (
                <>
                  <button type="button" onClick={() => {
                    setAuthError("");
                    setProfileImageFile(null);
                    setAuthMode("login");
                  }}>
                    {t("auth.login")}
                  </button>
                  <button type="button" onClick={() => {
                    setAuthError("");
                    setAuthMode("register");
                  }}>
                    {t("auth.register")}
                  </button>
                </>
              )}
            </div>
            {authError && !authMode && <p className="auth-feedback" role="alert">{authError}</p>}
            {authMode && !authUser && firebaseConfigured && (
              <form className="auth-panel" onSubmit={submitAuth}>
                <h2>{t(authMode === "register" ? "auth.registerTitle" : "auth.loginTitle")}</h2>
                <label>
                  {t("auth.email")}
                  <input
                    type="email"
                    value={authEmail}
                    onChange={(event) => setAuthEmail(event.target.value)}
                    autoComplete="email"
                    required
                  />
                </label>
                <label>
                  {t("auth.password")}
                  <input
                    type="password"
                    value={authPassword}
                    onChange={(event) => setAuthPassword(event.target.value)}
                    autoComplete={authMode === "register" ? "new-password" : "current-password"}
                    minLength={6}
                    required
                  />
                </label>
                {authMode === "register" && (
                  <div className="profile-image-field">
                    <label htmlFor="profileImage">{t("auth.profileImage")}</label>
                    <p className="profile-image-hint">{t("auth.imageSizeHint")}</p>
                    <input
                      id="profileImage"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleProfileImageChange}
                    />
                    {profileImagePreview ? (
                      <img className="profile-image-preview" src={profileImagePreview} alt={t("auth.profileImage")} />
                    ) : null}
                  </div>
                )}
                {authError && <p role="alert">{authError}</p>}
                <div className="auth-actions">
                  <button type="submit" disabled={authBusy || !firebaseConfigured}>
                    {authBusy ? t("auth.pending") : t(authMode === "register" ? "auth.submitRegister" : "auth.submitLogin")}
                  </button>
                  <button type="button" onClick={() => {
                    setAuthMode(null);
                    setProfileImageFile(null);
                    setAuthError("");
                  }}>
                    {t("auth.cancel")}
                  </button>
                </div>
              </form>
            )}
          </div>
              <div className="header-controls">
                <div className="reader-actions">
                  <button onClick={readPage}>{t("reader.read")}</button>
                  <button onClick={() => window.speechSynthesis?.cancel()}>{t("reader.stop")}</button>
                </div>
                <label htmlFor="readYear">{t("reader.year")}
                  <select id="readYear" value={readYear} onChange={(event) => setReadYear(event.target.value)}>
                    <option value="all">{t("reader.all")}</option>
                    {years.map((year) => <option value={year} key={year}>{year}</option>)}
                  </select>
                </label>
              </div>
            </div>
          </details>
        </div>
      </header>
      {installHelp ? (
        <div
          className="install-help-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setInstallHelp(null);
          }}
        >
          <section
            className="install-help-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-help-title"
          >
            <h2 id="install-help-title">{t("header.installHelpTitle")}</h2>
            <p>{installHelp}</p>
            <button ref={installHelpCloseRef} type="button" onClick={() => setInstallHelp(null)}>
              {t("header.close")}
            </button>
          </section>
        </div>
      ) : null}
      <main id="app">{pageContent}</main>
      <footer>{t("footer")}</footer>
    </>
  );
}

export default App;

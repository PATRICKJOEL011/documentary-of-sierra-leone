import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Image,
  Linking,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as Speech from "expo-speech";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar as ExpoStatusBar } from "expo-status-bar";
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
} from "./src/data.js";
import leaderProfiles from "./src/leaderProfiles.json";
import legendProfiles from "./src/legendProfiles.json";
import contentTranslations from "./src/contentTranslations/index.js";
import chineseLocaleData from "./src/chineseLocaleData.json";
import fullLocaleContent from "./src/fullLocaleContent.json";
import translations from "./src/translations.json";
import { authErrorMessage } from "./src/authErrorMessage.js";
import { auth, firebaseConfigured } from "./src/firebase";
import { uploadProfileImage } from "./src/profileImages";
import {
  leaderExpansions,
  legendExpansions,
  timelineExpansions,
} from "./src/historyExpansions.js";

const pages = ["home", "timeline", "legends", "presidents", "films", "quiz", "translate", "account"];
const navKeys = ["nav.home", "nav.timeline", "nav.legends", "nav.presidents", "nav.films", "nav.quiz", "nav.translate", "nav.account"];
const languages = [
  ["en", "English"],
  ["zh", "中文（简体）"],
  ["it", "Italiano"],
  ["es", "Español"],
  ["fr", "Français"],
  ["pt", "Português"],
];
const speechLocales = {
  en: "en-US",
  zh: "zh-CN",
  it: "it-IT",
  es: "es-ES",
  fr: "fr-FR",
  pt: "pt-PT",
};
const translationLanguageCodes = { zh: "zh-CN" };
const fullContentTranslations = {
  ...contentTranslations,
  ...fullLocaleContent,
  zh: chineseLocaleData,
};
const flagAccents = [
  {
    accent: "#28c76f",
    foreground: "#06150d",
    soft: "#173d2b",
    tagBackground: "#143b2a",
    tagText: "#8df2b2",
    border: "#2b6043",
    highlight: "#71e5a0",
  },
  {
    accent: "#f4f7fb",
    foreground: "#0a1422",
    soft: "#334255",
    tagBackground: "#354255",
    tagText: "#f4f7fb",
    border: "#596b80",
    highlight: "#f4f7fb",
  },
  {
    accent: "#45a4ff",
    foreground: "#041528",
    soft: "#123453",
    tagBackground: "#123453",
    tagText: "#8ecbff",
    border: "#2a4e70",
    highlight: "#72b7ff",
  },
];
const sierraLeoneFlagColors = ["#28c76f", "#ffffff", "#45a4ff"];
const filmTitleKeys = ["films.independence", "films.civilWar", "films.ebola", "films.covid"];
const presidentIndexes = {
  "Sir Milton Margai": 0,
  "Sir Albert Margai": 1,
  "Siaka Stevens": 2,
  "Joseph Saidu Momoh": 3,
  "Valentine Strasser": 4,
  "Ahmad Tejan Kabbah": 5,
  "Ernest Bai Koroma": 6,
  "Julius Maada Bio": 7,
};

function translate(language, key, values = {}) {
  const template = translations[language]?.[key] || translations.en[key] || key;
  return Object.entries(values).reduce(
    (text, [name, value]) => text.replaceAll(`{${name}}`, String(value)),
    template,
  );
}

function timelineCopy(entry, index, language) {
  const fullTranslation = fullContentTranslations[language]?.timeline?.[index];
  if (fullTranslation) return fullTranslation;
  const translation = timelineTranslations[language];
  if (!translation) return { title: entry[1], description: entry[2] };
  const position = timeline.findIndex((item) => item === entry);
  return {
    title: translation[position * 2] || entry[1],
    description: translation[position * 2 + 1] || entry[2],
  };
}

function Card({ children, style, accentBorder }) {
  return <View style={[styles.card, accentBorder ? { borderColor: accentBorder } : null, style]}>{children}</View>;
}

export default function App() {
  const { width: windowWidth } = useWindowDimensions();
  const [page, setPage] = useState("home");
  const [language, setLanguage] = useState("en");
  const [authUser, setAuthUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState(null);
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [profileImage, setProfileImage] = useState(null);
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [themeIndex, setThemeIndex] = useState(0);
  const [autoColors, setAutoColors] = useState(true);
  const [timelineTopic, setTimelineTopic] = useState("");
  const [quizLevel, setQuizLevel] = useState("easy");
  const [questionIndex, setQuestionIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [answer, setAnswer] = useState(null);
  const [unlockedLevel, setUnlockedLevel] = useState(1);
  const [failedImages, setFailedImages] = useState({});
  const [sourceText, setSourceText] = useState("");
  const [sourceLanguage, setSourceLanguage] = useState("auto");
  const [targetLanguage, setTargetLanguage] = useState("en");
  const [translatedText, setTranslatedText] = useState("");
  const [translationError, setTranslationError] = useState("");
  const [translationLoading, setTranslationLoading] = useState(false);
  const [speechTarget, setSpeechTarget] = useState(null);
  const [speechError, setSpeechError] = useState("");
  const speechRequestId = useRef(0);
  const gridColumns = windowWidth >= 1080 ? 3 : windowWidth >= 680 ? 2 : 1;
  const gridGap = 14;
  const gridCardWidth = gridColumns === 3 ? "31.5%" : gridColumns === 2 ? "47.5%" : "100%";
  const activeAccent = flagAccents[themeIndex];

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
    if (!autoColors) return undefined;
    const timer = setInterval(() => {
      setThemeIndex((current) => (current + 1) % flagAccents.length);
    }, 2500);
    return () => clearInterval(timer);
  }, [autoColors]);

  const t = (key, values) => translate(language, key, values);

  async function submitAuth() {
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
        setAuthMode(null);
        setAuthPassword("");
        setProfileImage(null);
        setPage("account");
        if (profileImage) {
          try {
            const photoURL = await uploadProfileImage(credential.user, profileImage);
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
      setProfileImage(null);
    } catch (error) {
      setAuthError(authErrorMessage(error, t));
    }
  }

  async function chooseProfileImage() {
    setAuthError("");
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (asset.fileSize && asset.fileSize > 2 * 1024 * 1024) {
        setAuthError(t("auth.imageTooLarge"));
        setProfileImage(null);
        return;
      }
      const mimeType = asset.mimeType || "image/jpeg";
      setProfileImage({
        uri: asset.uri,
        name: `profile.${mimeType.split("/")[1] || "jpg"}`,
        type: mimeType,
      });
    } catch (error) {
      setAuthError(error.message);
    }
  }

  useEffect(() => {
    if (!speechTarget) return;
    const belongsToPage = page === "translate"
      ? speechTarget === "source" || speechTarget === "result"
      : speechTarget.startsWith(`${page}-`);
    if (belongsToPage) return;
    speechRequestId.current += 1;
    setSpeechTarget(null);
    Speech.stop().catch((error) => {
      setSpeechError(error?.message || t("translate.audioFailed"));
    });
  }, [page, speechTarget, language]);

  async function stopReading() {
    const requestId = ++speechRequestId.current;
    setSpeechTarget(null);
    try {
      await Speech.stop();
    } catch (error) {
      if (speechRequestId.current === requestId) {
        setSpeechError(error?.message || t("translate.audioFailed"));
      }
    }
  }

  async function readAloud(target, contentToRead, languageCode) {
    const segments = (Array.isArray(contentToRead)
      ? contentToRead
      : [{ text: contentToRead, languageCode }])
      .filter((segment) => segment.text?.trim());
    if (!segments.length) return;

    setSpeechError("");
    const requestId = ++speechRequestId.current;
    if (speechTarget === target) {
      setSpeechTarget(null);
      try {
        await Speech.stop();
      } catch (error) {
        if (speechRequestId.current === requestId) {
          setSpeechError(error?.message || t("translate.audioFailed"));
        }
      }
      return;
    }

    try {
      await Speech.stop();
      if (speechRequestId.current !== requestId) return;

      setSpeechTarget(target);
      function speakSegment(index) {
        if (speechRequestId.current !== requestId) return;
        const segment = segments[index];
        const locale = segment.languageCode === "auto"
          ? undefined
          : speechLocales[segment.languageCode];

        try {
          Speech.speak(segment.text.trim(), {
            ...(locale ? { language: locale } : {}),
            onDone: () => {
              if (speechRequestId.current !== requestId) return;
              if (index < segments.length - 1) {
                speakSegment(index + 1);
              } else {
                setSpeechTarget(null);
              }
            },
            onStopped: () => {
              if (speechRequestId.current === requestId) setSpeechTarget(null);
            },
            onError: (error) => {
              if (speechRequestId.current !== requestId) return;
              setSpeechTarget(null);
              setSpeechError(error?.message || t("translate.audioFailed"));
            },
          });
        } catch (error) {
          if (speechRequestId.current !== requestId) return;
          setSpeechTarget(null);
          setSpeechError(error?.message || t("translate.audioFailed"));
        }
      }

      speakSegment(0);
    } catch (error) {
      if (speechRequestId.current === requestId) {
        setSpeechTarget(null);
        setSpeechError(error?.message || t("translate.audioFailed"));
      }
    }
  }

  function renderAudioButton(target, segments) {
    const active = speechTarget === target;
    return (
      <TouchableOpacity
        key={target}
        accessibilityRole="button"
        accessibilityLabel={active ? t("translate.stopAudio") : t("audio.readAloud")}
        style={[styles.audioButton, { borderColor: activeAccent.border }]}
        onPress={() => readAloud(target, segments)}
      >
        <Text style={[styles.audioButtonText, { color: activeAccent.highlight }]}>
          {active ? t("translate.stopAudio") : t("audio.readAloud")}
        </Text>
      </TouchableOpacity>
    );
  }

  const content = detailText[language] || fullContentTranslations[language]?.detailText || detailText.en;
  const article = articleText[language] || fullContentTranslations[language]?.articleText || articleText.en;
  const quizQuestions = useMemo(
    () => q.reduce((items, item, sourceIndex) => {
      if (item[6] !== quizLevel) return items;
      const localized = fullContentTranslations[language]?.quiz?.[sourceIndex];
      items.push(localized
        ? [localized.question, ...localized.options, item[5], item[6]]
        : item);
      return items;
    }, []).slice(0, 25),
    [language, quizLevel],
  );
  const currentQuestion = quizQuestions[questionIndex];
  const filteredTimeline = timeline.filter((entry, index) => {
    if (!timelineTopic.trim()) return true;
    const copy = timelineCopy(entry, index, language);
    return `${entry[0]} ${copy.title} ${copy.description}`
      .toLowerCase()
      .includes(timelineTopic.trim().toLowerCase());
  });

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
    const finalScore = score + (answer === currentQuestion[5] ? 1 : 0);
    if (questionIndex === quizQuestions.length - 1 && finalScore >= 20) {
      const levelNumber = { easy: 1, medium: 2, hard: 3 }[quizLevel];
      setUnlockedLevel((current) => Math.max(current, Math.min(3, levelNumber + 1)));
    }
    setQuestionIndex((current) => current + 1);
    setAnswer(null);
  }

  function renderHome() {
    return (
      <View>
        <View style={[styles.hero, { borderColor: activeAccent.border }]}>
          <Text style={[styles.tag, { backgroundColor: activeAccent.tagBackground, color: activeAccent.tagText }]}>1942 — 2026</Text>
          <Text style={styles.heroTitle}>{t("home.title")}</Text>
          <Text style={styles.heroText}>{t("home.description")}</Text>
          <TouchableOpacity style={[styles.primaryButton, { backgroundColor: activeAccent.accent }]} onPress={() => setPage("timeline")}>
            <Text style={[styles.primaryButtonText, { color: activeAccent.foreground }]}>{t("home.begin")} →</Text>
          </TouchableOpacity>
          <Image
            source={{ uri: "https://images.unsplash.com/photo-1547471080-7cc2caa01a7e?auto=format&fit=crop&w=900&q=80" }}
            style={styles.heroImage}
          />
        </View>
        <View style={[styles.grid, { gap: gridGap }]}>
          {[
            ["timeline", "home.timelineTitle", "home.timelineDescription"],
            ["legends", "home.legendsTitle", "home.legendsDescription"],
            ["presidents", "home.presidentsTitle", "home.presidentsDescription"],
            ["films", "home.filmsTitle", "home.filmsDescription"],
            ["quiz", "home.quizTitle", "home.quizDescription"],
          ].map(([target, title, description]) => (
            <TouchableOpacity
              key={target}
              style={[styles.gridItem, { width: gridCardWidth }]}
              onPress={() => setPage(target)}
              activeOpacity={0.8}
            >
              <Card style={styles.gridCard} accentBorder={activeAccent.border}>
                <Text style={styles.cardTitle}>{t(title)}</Text>
                <Text style={styles.body}>{t(description)}</Text>
              </Card>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    );
  }

  function renderTimeline() {
    return (
      <View>
        <Text style={styles.sectionTitle}>{t("section.timelineTitle")}</Text>
        <Text style={styles.muted}>{t("section.timelineNote")}</Text>
        <TextInput
          value={timelineTopic}
          onChangeText={setTimelineTopic}
          placeholder={t("timeline.topicPlaceholder")}
          placeholderTextColor="#7f91a4"
          style={styles.search}
        />
        <Text style={styles.muted}>{t("timeline.results", { count: filteredTimeline.length })}</Text>
        {filteredTimeline.map((entry, index) => {
          const copy = timelineCopy(entry, index, language);
          const translatedExpansion = fullContentTranslations[language]?.timelineExpansions?.[entry[1]];
          const expansion = translatedExpansion || timelineExpansions[entry[1]];
          const expansionLanguage = translatedExpansion ? language : "en";
          const speechSegments = [
            { text: `${entry[0]}. ${copy.title}. ${copy.description}`, languageCode: language },
            ...(expansion ? [{ text: `Extended reading. ${expansion}`, languageCode: expansionLanguage }] : []),
          ];
          return (
            <Card key={`${entry[0]}-${index}`} accentBorder={activeAccent.border}>
              <Text style={[styles.tag, { backgroundColor: activeAccent.tagBackground, color: activeAccent.tagText }]}>{entry[0]}</Text>
              <Text style={styles.cardTitle}>{copy.title}</Text>
              <Text style={styles.body}>{copy.description}</Text>
              {expansion ? (
                <View style={[styles.expandedReading, { borderTopColor: activeAccent.border }]}>
                  <Text style={[styles.expandedLabel, { color: activeAccent.highlight }]}>
                    {language === "en" || translatedExpansion ? t("content.extendedReading") : `${t("content.extendedReading")} (English)`}
                  </Text>
                  <Text style={styles.body}>{expansion}</Text>
                </View>
              ) : null}
              {renderAudioButton(`timeline-${entry[0]}-${index}`, speechSegments)}
            </Card>
          );
        })}
      </View>
    );
  }

  function renderLegends() {
    return (
      <View>
        <Text style={styles.sectionTitle}>{t("section.peopleTitle")}</Text>
        <Text style={styles.body}>{t("section.peopleNote")}</Text>
        <View style={[styles.grid, { gap: gridGap }]}>
          {legends.map((legend, index) => {
            const translatedProfile = fullContentTranslations[language]?.legendProfiles?.[legend[0]];
            const profile = translatedProfile || legendProfiles[legend[0]];
            const translatedExpansion = fullContentTranslations[language]?.legendExpansions?.[legend[0]];
            const expansion = translatedExpansion || legendExpansions[legend[0]];
            const expansionLanguage = translatedExpansion ? language : "en";
            const speechSegments = [
              { text: `${legend[0]}. ${content.legend[index]}`, languageCode: language },
              ...(profile ? [{
                text: profile,
                languageCode: translatedProfile ? language : "en",
              }] : []),
              ...(expansion ? [{ text: `Extended reading. ${expansion}`, languageCode: expansionLanguage }] : []),
            ];
            return (
              <View key={legend[0]} style={[styles.gridItem, { width: gridCardWidth }]}>
                <Card style={styles.gridCard} accentBorder={activeAccent.border}>
                  {legend[2] && !failedImages[legend[0]] ? (
                    <Image
                      source={{ uri: legend[2] }}
                      style={styles.portrait}
                      accessibilityLabel={legend[0]}
                      onError={() => setFailedImages((current) => ({
                        ...current,
                        [legend[0]]: true,
                      }))}
                    />
                  ) : (
                    <View style={[styles.initialPortrait, { backgroundColor: activeAccent.soft }]}>
                      <Text style={[styles.initialText, { color: activeAccent.highlight }]}>{legend[0].split(" ").map((part) => part[0]).join("")}</Text>
                    </View>
                  )}
                  <Text style={styles.cardTitle}>{legend[0]}</Text>
                  <Text style={styles.body}>{content.legend[index]}</Text>
                  <Text style={styles.profileText}>{profile}</Text>
                  {expansion ? (
                    <View style={[styles.expandedReading, { borderTopColor: activeAccent.border }]}>
                      <Text style={[styles.expandedLabel, { color: activeAccent.highlight }]}>
                        {language === "en" || translatedExpansion ? t("content.extendedReading") : `${t("content.extendedReading")} (English)`}
                      </Text>
                      <Text style={styles.body}>{expansion}</Text>
                    </View>
                  ) : null}
                  {renderAudioButton(`legends-${legend[0]}`, speechSegments)}
                </Card>
              </View>
            );
          })}
        </View>
      </View>
    );
  }

  function renderPresidents() {
    return (
      <View>
        <Text style={styles.sectionTitle}>{t("section.presidentsTitle")}</Text>
        <View style={[styles.grid, { gap: gridGap }]}>
          {presidents.map((president, index) => {
            const summary = content.pres[presidentIndexes[president[0]]]
              || fullContentTranslations[language]?.leaderSummaries?.[index]
              || president[2];
            const profile = fullContentTranslations[language]?.leaderProfiles?.[president[0]]
              || leaderProfiles[president[0]];
            const translatedExpansion = fullContentTranslations[language]?.leaderExpansions?.[president[0]];
            const expansion = translatedExpansion || leaderExpansions[president[0]];
            const role = fullContentTranslations[language]?.presidentRoles?.[index] || president[1];
            const expansionLanguage = translatedExpansion ? language : "en";
            const speechSegments = [
              { text: `${president[0]}. ${role}. ${summary}`, languageCode: language },
              ...(profile ? [{
                text: profile,
                languageCode: fullContentTranslations[language]?.leaderProfiles?.[president[0]] ? language : "en",
              }] : []),
              ...(expansion ? [{ text: `Extended reading. ${expansion}`, languageCode: expansionLanguage }] : []),
            ];
            return (
              <View key={president[0]} style={[styles.gridItem, { width: gridCardWidth }]}>
                <Card style={styles.gridCard} accentBorder={activeAccent.border}>
                  <Text style={[styles.tag, { backgroundColor: activeAccent.tagBackground, color: activeAccent.tagText }]}>{role}</Text>
                  <Text style={styles.cardTitle}>{president[0]}</Text>
                  <Text style={styles.body}>{summary}</Text>
                  <Text style={styles.profileText}>{profile}</Text>
                  {expansion ? (
                    <View style={[styles.expandedReading, { borderTopColor: activeAccent.border }]}>
                      <Text style={[styles.expandedLabel, { color: activeAccent.highlight }]}>
                        {language === "en" || translatedExpansion ? t("content.extendedReading") : `${t("content.extendedReading")} (English)`}
                      </Text>
                      <Text style={styles.body}>{expansion}</Text>
                    </View>
                  ) : null}
                  {renderAudioButton(`presidents-${president[0]}`, speechSegments)}
                </Card>
              </View>
            );
          })}
        </View>
        <Text style={styles.muted}>{article.incomplete}</Text>
      </View>
    );
  }

  function renderFilms() {
    return (
      <View>
        <Text style={styles.sectionTitle}>{t("section.filmsTitle")}</Text>
        <View style={[styles.grid, { gap: gridGap }]}>
          {films.map((film, index) => (
            <View key={film[0]} style={[styles.gridItem, { width: gridCardWidth }]}>
              <Card style={styles.gridCard} accentBorder={activeAccent.border}>
                <Text style={styles.cardTitle}>{t(filmTitleKeys[index])}</Text>
                <Text style={styles.body}>{content.film[index]}</Text>
                <TouchableOpacity style={[styles.primaryButton, { backgroundColor: activeAccent.accent }]} onPress={() => Linking.openURL(film[2])}>
                  <Text style={[styles.primaryButtonText, { color: activeAccent.foreground }]}>{t("films.watch")}</Text>
                </TouchableOpacity>
              </Card>
            </View>
          ))}
        </View>
        <Text style={styles.muted}>{t("section.filmsNote")}</Text>
      </View>
    );
  }

  function renderTranslator() {
    const sourceOptions = [["auto", t("translate.detect")], ...languages];
    async function translateText() {
      const text = sourceText.trim();
      if (!text) return;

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
        );
        if (!response.ok) throw new Error(t("translate.requestFailed"));
        const result = await response.json();
        if (Number(result?.responseStatus) !== 200) {
          throw new Error(t("translate.requestFailed"));
        }
        const translated = result?.responseData?.translatedText?.trim();
        if (!translated) throw new Error(t("translate.noResult"));
        setTranslatedText(translated);
      } catch (error) {
        setTranslationError(error?.message || t("translate.requestFailed"));
      } finally {
        setTranslationLoading(false);
      }
    }

    function openTranslation() {
      const text = sourceText.trim();
      if (!text) return;
      const sourceCode = translationLanguageCodes[sourceLanguage] || sourceLanguage;
      const targetCode = translationLanguageCodes[targetLanguage] || targetLanguage;
      const url = `https://translate.google.com/?sl=${encodeURIComponent(sourceCode)}&tl=${encodeURIComponent(targetCode)}&text=${encodeURIComponent(text)}&op=translate`;
      Linking.openURL(url);
    }

    return (
      <Card accentBorder={activeAccent.border}>
        <Text style={styles.sectionTitle}>{t("translate.title")}</Text>
        <Text style={styles.body}>{t("translate.description")}</Text>
        <Text style={styles.fieldLabel}>{t("translate.sourceLanguage")}</Text>
        <View style={styles.chips}>
          {sourceOptions.map(([code, name]) => (
            <TouchableOpacity
              key={code}
              style={[
                styles.chip,
                sourceLanguage === code && {
                  backgroundColor: activeAccent.accent,
                  borderColor: activeAccent.accent,
                },
              ]}
              onPress={() => {
                if (speechTarget) void stopReading();
                setSpeechError("");
                setSourceLanguage(code);
                setTranslatedText("");
                setTranslationError("");
              }}
            >
              <Text
                style={[
                  styles.chipText,
                  sourceLanguage === code && { color: activeAccent.foreground },
                ]}
              >
                {name}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <Text style={styles.fieldLabel}>{t("translate.targetLanguage")}</Text>
        <View style={styles.chips}>
          {languages.map(([code, name]) => (
            <TouchableOpacity
              key={code}
              style={[
                styles.chip,
                targetLanguage === code && {
                  backgroundColor: activeAccent.accent,
                  borderColor: activeAccent.accent,
                },
              ]}
              onPress={() => {
                if (speechTarget) void stopReading();
                setSpeechError("");
                setTargetLanguage(code);
                setTranslatedText("");
                setTranslationError("");
              }}
            >
              <Text
                style={[
                  styles.chipText,
                  targetLanguage === code && { color: activeAccent.foreground },
                ]}
              >
                {name}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <TextInput
          value={sourceText}
          onChangeText={(text) => {
            if (speechTarget) void stopReading();
            setSpeechError("");
            setSourceText(text);
            setTranslatedText("");
            setTranslationError("");
          }}
          placeholder={t("translate.placeholder")}
          placeholderTextColor="#7f91a4"
          multiline
          textAlignVertical="top"
          style={styles.translatorInput}
        />
        <TouchableOpacity
          accessibilityRole="button"
          style={[
            styles.secondaryButton,
            { borderColor: activeAccent.border },
            !sourceText.trim() && styles.chipDisabled,
          ]}
          disabled={!sourceText.trim()}
          onPress={() => readAloud("source", sourceText, sourceLanguage)}
        >
          <Text style={[styles.secondaryButtonText, { color: activeAccent.highlight }]}>
            {speechTarget === "source" ? t("translate.stopAudio") : t("translate.listenSource")}
          </Text>
        </TouchableOpacity>
        {speechError ? <Text style={styles.errorText}>{speechError}</Text> : null}
        <TouchableOpacity
          style={[
            styles.primaryButton,
            { backgroundColor: activeAccent.accent },
            !sourceText.trim() && styles.chipDisabled,
          ]}
          disabled={!sourceText.trim() || translationLoading}
          onPress={translateText}
        >
          <Text style={[styles.primaryButtonText, { color: activeAccent.foreground }]}>
            {translationLoading ? t("translate.loading") : t("translate.action")}
          </Text>
        </TouchableOpacity>
        {translationError ? (
          <View style={styles.translationResult}>
            <Text style={styles.errorText}>{translationError}</Text>
            <TouchableOpacity
              style={[styles.secondaryButton, { borderColor: activeAccent.border }]}
              onPress={openTranslation}
            >
              <Text style={[styles.secondaryButtonText, { color: activeAccent.highlight }]}>
                {t("translate.fallback")}
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}
        {translatedText ? (
          <View style={styles.translationResult}>
            <Text style={styles.fieldLabel}>{t("translate.result")}</Text>
            <Text selectable style={styles.translatedText}>{translatedText}</Text>
            <TouchableOpacity
              accessibilityRole="button"
              style={[styles.secondaryButton, { borderColor: activeAccent.border }]}
              onPress={() => readAloud("result", translatedText, targetLanguage)}
            >
              <Text style={[styles.secondaryButtonText, { color: activeAccent.highlight }]}>
                {speechTarget === "result" ? t("translate.stopAudio") : t("translate.listenResult")}
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </Card>
    );
  }

  function renderQuiz() {
    const completed = questionIndex >= quizQuestions.length;
    const passed = completed && score >= 20;
    return (
      <Card accentBorder={activeAccent.border}>
        <Text style={styles.sectionTitle}>{t("quiz.title")}</Text>
        <View style={styles.chips}>
          {["easy", "medium", "hard"].map((level) => {
            const disabled = level === "medium" ? unlockedLevel < 2 : level === "hard" ? unlockedLevel < 3 : false;
            return (
              <TouchableOpacity
                key={level}
                disabled={disabled}
                style={[
                  styles.chip,
                  quizLevel === level && {
                    backgroundColor: activeAccent.accent,
                    borderColor: activeAccent.accent,
                  },
                  disabled && styles.chipDisabled,
                ]}
                onPress={() => changeQuizLevel(level)}
              >
                <Text
                  style={[
                    styles.chipText,
                    quizLevel === level && { color: activeAccent.foreground },
                  ]}
                >
                  {t(`quiz.${level}`)}{disabled ? " 🔒" : ""}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        {completed ? (
          <View>
            <Text style={styles.cardTitle}>{passed ? t("quiz.passed") : t("quiz.notPassed")}</Text>
            <Text style={styles.body}>{t("quiz.score", { score, total: quizQuestions.length })}</Text>
            {passed && quizLevel !== "hard" && (
              <TouchableOpacity style={[styles.primaryButton, { backgroundColor: activeAccent.accent }]} onPress={() => changeQuizLevel(quizLevel === "easy" ? "medium" : "hard")}>
                <Text style={[styles.primaryButtonText, { color: activeAccent.foreground }]}>
                  {t("quiz.unlock", {
                    level: t(`quiz.${quizLevel === "easy" ? "medium" : "hard"}`).toLowerCase(),
                  })}
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.secondaryButton} onPress={() => changeQuizLevel(quizLevel)}>
              <Text style={styles.secondaryButtonText}>{t("quiz.tryAgain")}</Text>
            </TouchableOpacity>
          </View>
        ) : currentQuestion ? (
          <View>
            <Text style={styles.muted}>{t("quiz.questionProgress", { question: questionIndex + 1, total: quizQuestions.length, score })}</Text>
            <Text style={styles.cardTitle}>{currentQuestion[0]}</Text>
            {currentQuestion.slice(1, 5).map((choice, index) => (
              <TouchableOpacity
                key={choice}
                disabled={answer !== null}
                style={[
                  styles.answer,
                  answer !== null && index === currentQuestion[5] && styles.correct,
                  answer !== null && index === answer && index !== currentQuestion[5] && styles.wrong,
                ]}
                onPress={() => submitAnswer(index)}
              >
                <Text style={styles.answerText}>{["A", "B", "C", "D"][index]}. {choice}</Text>
              </TouchableOpacity>
            ))}
            {answer !== null && (
              <View>
                <Text style={styles.feedback}>
                  {answer === currentQuestion[5]
                    ? t("quiz.correct")
                    : t("quiz.incorrect", { answer: currentQuestion[currentQuestion[5] + 1] })}
                </Text>
                <TouchableOpacity style={[styles.primaryButton, { backgroundColor: activeAccent.accent }]} onPress={nextQuestion}>
                  <Text style={[styles.primaryButtonText, { color: activeAccent.foreground }]}>{t("quiz.next")}</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        ) : null}
      </Card>
    );
  }

  function renderAccount() {
    if (authLoading) {
      return <Text style={styles.muted}>{t("auth.pending")}</Text>;
    }
    if (!authUser) {
      return (
        <Card accentBorder={activeAccent.border}>
          <Text style={styles.sectionTitle}>{t("account.title")}</Text>
          <Text style={styles.body}>{t("account.loginRequired")}</Text>
          <View style={styles.accountActions}>
            <TouchableOpacity
              accessibilityRole="button"
              style={[styles.primaryButton, { backgroundColor: activeAccent.accent }]}
              onPress={() => {
                setAuthError("");
                setAuthMode("login");
              }}
            >
              <Text style={[styles.primaryButtonText, { color: activeAccent.foreground }]}>
                {t("auth.login")}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              style={styles.secondaryButton}
              onPress={() => {
                setAuthError("");
                setAuthMode("register");
              }}
            >
              <Text style={styles.secondaryButtonText}>{t("auth.register")}</Text>
            </TouchableOpacity>
          </View>
        </Card>
      );
    }

    return (
      <Card accentBorder={activeAccent.border}>
        {authUser.photoURL ? (
          <Image source={{ uri: authUser.photoURL }} style={styles.accountAvatar} />
        ) : null}
        <Text style={styles.sectionTitle}>{t("account.title")}</Text>
        <Text style={styles.body}>{t("account.welcome", { email: authUser.email })}</Text>
        <Text style={styles.muted}>
          {t("account.created", {
            date: authUser.metadata?.creationTime
              ? new Date(authUser.metadata.creationTime).toLocaleString()
              : "",
          })}
        </Text>
        <TouchableOpacity
          accessibilityRole="button"
          style={[styles.primaryButton, { backgroundColor: activeAccent.accent }]}
          onPress={signOutUser}
        >
          <Text style={[styles.primaryButtonText, { color: activeAccent.foreground }]}>
            {t("auth.logout")}
          </Text>
        </TouchableOpacity>
      </Card>
    );
  }

  const contentView = {
    home: renderHome,
    timeline: renderTimeline,
    legends: renderLegends,
    presidents: renderPresidents,
    films: renderFilms,
    quiz: renderQuiz,
    translate: renderTranslator,
    account: renderAccount,
  }[page]();

  return (
    <SafeAreaProvider>
      <SafeAreaView style={[styles.safe, { backgroundColor: "#07111d" }]}>
        <ExpoStatusBar style="light" />
        <StatusBar barStyle="light-content" />
        <View style={[styles.header, { borderBottomColor: activeAccent.border }]}>
          <Text style={styles.appTitle}>🇸🇱 Sierra Leone: Stories &amp; History</Text>
          <Text style={styles.subtitle}>{t("subtitle")}</Text>
          <View style={styles.themeControlRow}>
            <View style={styles.flagSwatches} accessibilityLabel="Green, white and blue flag colors">
              {sierraLeoneFlagColors.map((color, index) => (
                <View
                  key={color}
                  style={[
                    styles.flagSwatch,
                    { backgroundColor: color },
                    themeIndex === index && {
                      borderWidth: 2,
                      borderColor: index === 1 ? "#8291a3" : activeAccent.accent,
                    },
                  ]}
                />
              ))}
            </View>
            <TouchableOpacity
              style={[styles.themeToggle, { borderColor: activeAccent.border }]}
              onPress={() => setAutoColors((current) => !current)}
              accessibilityRole="button"
              accessibilityState={{ checked: autoColors }}
            >
              <Text style={[styles.themeToggleText, { color: activeAccent.highlight }]}>
                {t(autoColors ? "theme.pause" : "theme.resume")}
              </Text>
            </TouchableOpacity>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.languageRow}>
            {languages.map(([code, name]) => (
              <TouchableOpacity
                key={code}
                style={[
                  styles.languageChip,
                  language === code && {
                    backgroundColor: activeAccent.accent,
                    borderColor: activeAccent.accent,
                  },
                ]}
                onPress={() => {
                  if (speechTarget) void stopReading();
                  setLanguage(code);
                  setTargetLanguage(code);
                }}
              >
                <Text style={[styles.languageText, language === code && { color: activeAccent.foreground }]}>
                  {name}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          <View style={styles.accountControls}>
            {authLoading ? (
              <Text style={styles.accountText}>{t("auth.pending")}</Text>
            ) : authUser ? (
              <>
                <Text style={styles.accountText}>
                  {t("auth.signedIn", { email: authUser.email || "" })}
                </Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  style={[styles.authButton, { borderColor: activeAccent.border }]}
                  onPress={signOutUser}
                >
                  <Text style={[styles.authButtonText, { color: activeAccent.highlight }]}>
                    {t("auth.logout")}
                  </Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <TouchableOpacity
                  accessibilityRole="button"
                  style={[styles.authButton, { borderColor: activeAccent.border }]}
                  onPress={() => {
                    setAuthError("");
                    setAuthMode("login");
                  }}
                >
                  <Text style={[styles.authButtonText, { color: activeAccent.highlight }]}>
                    {t("auth.login")}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  style={[styles.authButton, { borderColor: activeAccent.border }]}
                  onPress={() => {
                    setAuthError("");
                    setAuthMode("register");
                  }}
                >
                  <Text style={[styles.authButtonText, { color: activeAccent.highlight }]}>
                    {t("auth.register")}
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
        <View style={[styles.navWrap, { borderBottomColor: activeAccent.border }]}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.nav}>
            {pages.map((id, index) => (
              <TouchableOpacity
                key={id}
                style={[
                  styles.navButton,
                  page === id && { backgroundColor: activeAccent.soft },
                ]}
                onPress={() => setPage(id)}
              >
                <Text style={[styles.navText, page === id && { color: activeAccent.highlight }]}>
                  {t(navKeys[index])}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
          {authError && !authMode ? (
            <Text accessibilityRole="alert" style={styles.errorText}>{authError}</Text>
          ) : null}
          {authMode && !authUser ? (
            <View style={styles.authPanel}>
              <Text style={styles.cardTitle}>
                {t(authMode === "register" ? "auth.registerTitle" : "auth.loginTitle")}
              </Text>
              {!firebaseConfigured ? (
                <Text style={styles.errorText}>{t("auth.setupRequired")}</Text>
              ) : null}
              <Text style={styles.fieldLabel}>{t("auth.email")}</Text>
              <TextInput
                accessibilityLabel={t("auth.email")}
                autoCapitalize="none"
                autoComplete="email"
                autoCorrect={false}
                keyboardType="email-address"
                onChangeText={setAuthEmail}
                style={styles.authInput}
                textContentType="emailAddress"
                value={authEmail}
              />
              <Text style={styles.fieldLabel}>{t("auth.password")}</Text>
              <TextInput
                accessibilityLabel={t("auth.password")}
                autoCapitalize="none"
                autoComplete={authMode === "register" ? "new-password" : "current-password"}
                onChangeText={setAuthPassword}
                secureTextEntry
                style={styles.authInput}
                textContentType={authMode === "register" ? "newPassword" : "password"}
                value={authPassword}
              />
              {authMode === "register" ? (
                <View>
                  <Text style={styles.fieldLabel}>{t("auth.profileImage")}</Text>
                  <TouchableOpacity
                    accessibilityRole="button"
                    disabled={authBusy}
                    style={styles.secondaryButton}
                    onPress={chooseProfileImage}
                  >
                    <Text style={styles.secondaryButtonText}>
                      {profileImage ? t("auth.changeImage") : t("auth.addImage")}
                    </Text>
                  </TouchableOpacity>
                  {profileImage ? (
                    <Image source={{ uri: profileImage.uri }} style={styles.profileImagePreview} />
                  ) : null}
                </View>
              ) : null}
              {authError ? (
                <Text accessibilityRole="alert" style={styles.errorText}>{authError}</Text>
              ) : null}
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={{
                  disabled: authBusy || !firebaseConfigured || !authEmail.trim() || !authPassword,
                }}
                disabled={authBusy || !firebaseConfigured || !authEmail.trim() || !authPassword}
                style={[styles.primaryButton, { backgroundColor: activeAccent.accent }]}
                onPress={submitAuth}
              >
                <Text style={[styles.primaryButtonText, { color: activeAccent.foreground }]}>
                  {authBusy
                    ? t("auth.pending")
                    : t(authMode === "register" ? "auth.submitRegister" : "auth.submitLogin")}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.secondaryButton}
                onPress={() => {
                  setAuthMode(null);
                  setAuthError("");
                }}
              >
                <Text style={styles.secondaryButtonText}>{t("auth.cancel")}</Text>
              </TouchableOpacity>
            </View>
          ) : null}
          {contentView}
          <Text style={styles.footer}>{t("footer")}</Text>
        </ScrollView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#07111d" },
  header: { backgroundColor: "#091522", paddingHorizontal: 18, paddingTop: 10, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: "#1a2a3c" },
  appTitle: { color: "#f4f7fb", fontSize: 20, fontWeight: "900", letterSpacing: 0.2 },
  subtitle: { color: "#a9bacb", marginTop: 4, marginBottom: 10 },
  accountControls: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8, marginTop: 10 },
  accountActions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  accountText: { color: "#e8eef5", flexShrink: 1 },
  authButton: { backgroundColor: "#101d2b", borderWidth: 1, borderRadius: 10, paddingHorizontal: 11, paddingVertical: 7 },
  authButtonText: { fontSize: 12, fontWeight: "800" },
  authPanel: { backgroundColor: "#101d2b", borderWidth: 1, borderColor: "#30465b", borderRadius: 14, padding: 14, marginTop: 10 },
  authInput: { color: "#edf3f8", backgroundColor: "#0c1826", borderRadius: 10, borderWidth: 1, borderColor: "#30465b", paddingHorizontal: 12, paddingVertical: 10, marginBottom: 10 },
  profileImagePreview: { width: 84, height: 84, borderRadius: 42, marginTop: 10, marginBottom: 5, backgroundColor: "#1a2b3d" },
  accountAvatar: { width: 104, height: 104, borderRadius: 52, marginBottom: 12, backgroundColor: "#1a2b3d" },
  themeControlRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 10 },
  flagSwatches: { flexDirection: "row", alignItems: "center", gap: 5 },
  flagSwatch: { width: 30, height: 11, borderRadius: 6, borderWidth: 1, borderColor: "transparent" },
  themeToggle: { backgroundColor: "#101d2b", borderWidth: 1, borderRadius: 10, paddingHorizontal: 11, paddingVertical: 7 },
  themeToggleText: { fontSize: 12, fontWeight: "800" },
  languageRow: { gap: 7 },
  languageChip: { backgroundColor: "#102033", borderWidth: 1, borderColor: "#2b4056", borderRadius: 18, paddingHorizontal: 12, paddingVertical: 7 },
  languageChipActive: { backgroundColor: "#28c76f", borderColor: "#28c76f" },
  languageText: { color: "#edf3f8", fontSize: 12, fontWeight: "800" },
  navWrap: { backgroundColor: "#0c1928", borderBottomWidth: 1, borderBottomColor: "#203247" },
  nav: { gap: 7, paddingHorizontal: 14, paddingVertical: 9 },
  navButton: { borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10 },
  navButtonActive: { backgroundColor: "#173d2b" },
  navText: { color: "#b5c3d1", fontWeight: "800" },
  navTextActive: { color: "#65e397" },
  scroll: { flex: 1, backgroundColor: "#081321" },
  content: { padding: 16, paddingBottom: 44, maxWidth: 1192, width: "100%", alignSelf: "center" },
  grid: { width: "100%", flexDirection: "row", flexWrap: "wrap", alignItems: "stretch", justifyContent: "space-between" },
  gridItem: { minWidth: 0 },
  gridCard: { flex: 1, marginBottom: 0 },
  hero: { backgroundColor: "#102135", borderWidth: 1, borderColor: "#233b52", borderRadius: 22, padding: 20, marginBottom: 16, overflow: "hidden" },
  heroTitle: { color: "#f3f7fb", fontSize: 32, fontWeight: "900", marginTop: 8 },
  heroText: { color: "#c2cfdb", lineHeight: 23, marginVertical: 10 },
  heroImage: { width: "100%", height: 230, borderRadius: 15, marginTop: 14, backgroundColor: "#1a2b3d" },
  tag: { alignSelf: "flex-start", backgroundColor: "#143b2a", color: "#8df2b2", borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6, overflow: "hidden", fontWeight: "900", marginBottom: 9 },
  sectionTitle: { color: "#f3f7fb", fontSize: 25, fontWeight: "900", marginBottom: 9 },
  cardTitle: { color: "#f0f5fa", fontSize: 18, fontWeight: "900", marginBottom: 7 },
  expandedReading: { borderTopWidth: 1, borderTopColor: "#293d50", marginTop: 12, paddingTop: 12 },
  expandedLabel: { color: "#71e5a0", fontSize: 14, fontWeight: "900", marginBottom: 8 },
  card: { backgroundColor: "#111e2d", borderRadius: 17, borderWidth: 1, borderColor: "#26394d", padding: 17, marginBottom: 12, shadowColor: "#000", shadowOffset: { width: 0, height: 7 }, shadowOpacity: 0.2, shadowRadius: 16, elevation: 4 },
  body: { color: "#c4d0dc", lineHeight: 22, marginBottom: 8 },
  muted: { color: "#91a2b4", lineHeight: 21, marginBottom: 11 },
  profileText: { color: "#aebdca", lineHeight: 21, marginTop: 7 },
  portrait: { width: "100%", height: 210, borderRadius: 13, marginBottom: 12, backgroundColor: "#1a2b3d" },
  initialPortrait: { width: "100%", height: 150, borderRadius: 13, marginBottom: 12, backgroundColor: "#143b2a", alignItems: "center", justifyContent: "center" },
  initialText: { color: "#8df2b2", fontSize: 42, fontWeight: "900" },
  search: { color: "#eef4f9", backgroundColor: "#101d2b", borderRadius: 12, borderWidth: 1, borderColor: "#30465b", paddingHorizontal: 14, paddingVertical: 12, marginBottom: 11 },
  fieldLabel: { color: "#e8eef5", fontWeight: "900", marginBottom: 7 },
  translatorInput: { color: "#edf3f8", backgroundColor: "#0c1826", borderRadius: 12, borderWidth: 1, borderColor: "#30465b", minHeight: 150, paddingHorizontal: 14, paddingVertical: 13, marginTop: 9, marginBottom: 5 },
  translationResult: { backgroundColor: "#0c1a28", borderRadius: 12, borderWidth: 1, borderColor: "#30465b", padding: 14, marginTop: 13 },
  translatedText: { color: "#d4dee8", lineHeight: 24, fontSize: 16 },
  errorText: { color: "#ff9d9d", lineHeight: 21, marginBottom: 5 },
  primaryButton: { backgroundColor: "#28c76f", borderRadius: 11, alignItems: "center", paddingVertical: 12, paddingHorizontal: 16, marginTop: 8 },
  primaryButtonText: { color: "#06150d", fontWeight: "900" },
  secondaryButton: { backgroundColor: "#142337", borderRadius: 11, borderWidth: 1, borderColor: "#3d5a74", alignItems: "center", paddingVertical: 11, marginTop: 9 },
  secondaryButtonText: { color: "#d4e4f2", fontWeight: "800" },
  audioButton: { alignSelf: "flex-start", backgroundColor: "#142337", borderRadius: 10, borderWidth: 1, borderColor: "#3d5a74", paddingHorizontal: 12, paddingVertical: 8, marginTop: 5 },
  audioButtonText: { color: "#d4e4f2", fontSize: 13, fontWeight: "800" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 13 },
  chip: { backgroundColor: "#102033", borderRadius: 20, borderWidth: 1, borderColor: "#334b62", paddingHorizontal: 13, paddingVertical: 9 },
  chipActive: { backgroundColor: "#28c76f", borderColor: "#28c76f" },
  chipDisabled: { opacity: 0.45 },
  chipText: { color: "#e0e9f1", fontWeight: "800" },
  answer: { backgroundColor: "#172638", borderRadius: 11, borderWidth: 1, borderColor: "#30465b", padding: 13, marginTop: 9 },
  answerText: { color: "#e0e8f0", lineHeight: 21 },
  correct: { backgroundColor: "#153b2a", borderColor: "#28c76f" },
  wrong: { backgroundColor: "#44242d", borderColor: "#d75d72" },
  feedback: { color: "#86edaa", fontWeight: "900", marginTop: 13 },
  footer: { color: "#7f91a4", textAlign: "center", marginTop: 18, marginBottom: 20 },
});
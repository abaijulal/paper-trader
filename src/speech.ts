// The Web Speech API is not in TypeScript's built-in DOM types, so we describe
// just the parts we use. Safari and Chrome expose it as webkitSpeechRecognition.
interface SpeechRecognitionAlternative {
  transcript: string;
}

interface SpeechRecognitionResult {
  isFinal: boolean;
  0: SpeechRecognitionAlternative;
}

interface SpeechRecognitionEvent {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResult>;
}

interface SpeechRecognitionErrorEvent {
  error: string;
}

interface SpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionConstructor = new () => SpeechRecognition;

export interface DictationHandlers {
  /** Called with all text finalized so far, plus words still being recognized. */
  onTranscript(finalText: string, interimText: string): void;
  onError(message: string): void;
  onStop(): void;
}

export interface Dictation {
  stop(): void;
}

function findRecognizer(): SpeechRecognitionConstructor | undefined {
  const speechWindow = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
}

export function isDictationSupported(): boolean {
  return findRecognizer() !== undefined;
}

function describeError(error: string): string {
  switch (error) {
    case "not-allowed":
    case "service-not-allowed":
      return "Microphone access was blocked. Allow the microphone for this site in your browser settings, then try again.";
    case "no-speech":
      return "Didn't hear anything. Try again a little closer to the mic.";
    case "audio-capture":
      return "No microphone was found.";
    case "network":
      return "Speech recognition needs an internet connection.";
    default:
      return `Recording stopped unexpectedly (${error}).`;
  }
}

export function startDictation(handlers: DictationHandlers): Dictation {
  const Recognizer = findRecognizer();
  if (Recognizer === undefined) {
    throw new Error("Speech recognition is not supported in this browser");
  }
  const recognition = new Recognizer();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = navigator.language || "en-US";

  let finalText = "";
  recognition.onresult = (event) => {
    let interimText = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      if (result.isFinal) {
        finalText += result[0].transcript;
      } else {
        interimText += result[0].transcript;
      }
    }
    handlers.onTranscript(finalText, interimText);
  };
  recognition.onerror = (event) => {
    if (event.error !== "aborted") {
      handlers.onError(describeError(event.error));
    }
  };
  recognition.onend = () => handlers.onStop();
  recognition.start();

  return { stop: () => recognition.stop() };
}

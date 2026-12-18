// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";

// Regressão: com a tela de resultado do quiz A aberta, clicar em "Fazer Quiz"
// de outro item troca o `quizId`, mas o componente continuava mostrando o
// resultado do quiz A (o estado de submissão não acompanhava a troca), e o
// aluno ficava sem ação para seguir.

const QUIZZES = {
  "curso/plano": {
    minPercentage: 0,
    allowRetry: false,
    questions: [
      { id: "q1", questionType: "open-ended", question: "Pergunta do Plano de Ensino" },
    ],
  },
  "curso/aula": {
    minPercentage: 0,
    allowRetry: false,
    questions: [
      { id: "q1", questionType: "open-ended", question: "Pergunta da Aula Inaugural" },
    ],
  },
};

vi.mock("react-toastify", () => ({
  toast: { warn: vi.fn(), info: vi.fn(), error: vi.fn(), success: vi.fn() },
}));
vi.mock("$context/AuthContext", () => ({
  useAuth: () => ({ userDetails: { userId: "aluno-1" } }),
}));
vi.mock("$api/services/courses/quizFetch", () => ({
  fetchQuizQuestions: vi.fn(async (quizId) => QUIZZES[quizId]),
}));
vi.mock("$api/services/courses/quizSubmission", () => ({
  saveQuizResults: vi.fn(async () => ({ success: true })),
}));
vi.mock("$components/common/MarkdownEditor", () => ({
  MarkdownView: ({ markdown }) => <div>{markdown}</div>,
}));
vi.mock("$components/common/QuestionImage", () => ({ default: () => null }));

const { default: Quiz } = await import("./index.jsx");

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

const videos = [
  { id: "plano", isSlide: true },
  { id: "aula", isSlide: false },
];

const renderQuiz = async (quizId, currentVideoId) => {
  await act(async () => {
    root.render(
      <Quiz
        quizId={quizId}
        courseId="curso"
        currentVideoId={currentVideoId}
        videos={videos}
        onComplete={vi.fn()}
        onSubmit={vi.fn()}
        onNextVideo={vi.fn()}
      />
    );
  });
};

const text = () => container.textContent;

const answerAndFinish = async () => {
  const textarea = container.querySelector("textarea");
  const setValue = Object.getOwnPropertyDescriptor(
    window.HTMLTextAreaElement.prototype,
    "value"
  ).set;
  await act(async () => {
    setValue.call(textarea, "minha resposta");
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const finish = [...container.querySelectorAll("button")].find(
    (b) => b.textContent.trim() === "Finalizar"
  );
  await act(async () => {
    finish.click();
    // handleNext adia a submissão em 100 ms.
    await new Promise((r) => setTimeout(r, 150));
  });
};

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("Quiz: troca de quiz com o resultado aberto", () => {
  it("abre as questões do novo quiz em vez de manter o resultado do anterior", async () => {
    await renderQuiz("curso/plano", "plano");
    expect(text()).toContain("Pergunta do Plano de Ensino");

    await answerAndFinish();
    expect(text()).toContain("Resultado do Quiz");

    // Aluno clica em "Fazer Quiz" da Aula Inaugural na lista lateral.
    await renderQuiz("curso/aula", "aula");

    expect(text()).not.toContain("Resultado do Quiz");
    expect(text()).toContain("Pergunta da Aula Inaugural");
  });
});

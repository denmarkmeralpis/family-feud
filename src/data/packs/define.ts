import type { Question, QuestionPack } from '../../game/types';

type AnswerTuple = [text: string, points: number];
type QuestionDraft = Omit<Question, 'id'>;

/** q('Name a fruit', ['Apple', 32], ['Banana', 21], ...) */
export function q(prompt: string, ...answers: AnswerTuple[]): QuestionDraft {
  return { prompt, answers: answers.map(([text, points]) => ({ text, points })) };
}

export function definePack(
  id: string,
  name: string,
  description: string,
  questions: QuestionDraft[],
): QuestionPack {
  return {
    id,
    name,
    description,
    builtIn: true,
    questions: questions.map((question, i) => ({
      id: `${id}-${i + 1}`,
      prompt: question.prompt,
      answers: [...question.answers].sort((a, b) => b.points - a.points),
    })),
  };
}

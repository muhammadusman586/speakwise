import type { Metadata } from "next";
import { Logo } from "@/components/landing/logo";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What Speakwise stores, who processes it, and how to delete it.",
};

const sections = [
  {
    title: "What we store",
    items: [
      "Your name and email, from sign-up.",
      "Each practice call: audio, transcript, report and any code you write.",
      "Your English level, goal, language choice and notebook ticks.",
      "Your code mentor results. Mentor calls are not recorded.",
      "Your time zone, in a cookie in your browser, so days and times are right.",
    ],
  },
  {
    title: "Who processes it",
    items: [
      "Clerk handles sign-in.",
      "LiveKit carries the call and passes it to AssemblyAI, OpenAI and Cartesia, which turn speech into text, write replies and speak them. They don’t keep it or train on it.",
      "Vercel runs the site. Neon stores your data and audio.",
      "When you practise a sentence aloud, your browser turns speech into text. It may send that audio to its maker, such as Google or Apple.",
    ],
  },
  {
    title: "How long we keep it",
    items: ["Until you delete it. Calls don’t expire on their own."],
  },
  {
    title: "How to delete it",
    items: [
      "Delete a call from History or its report. Its audio, transcript and report are removed.",
      "Delete your account from Level & language. Everything we store about you is removed with it.",
    ],
  },
  {
    title: "What we don’t do",
    items: ["We don’t sell your data, show ads or use tracking tools."],
  },
];

export default function PrivacyPage() {
  return (
    <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[680px] px-6 py-10 sm:py-16">
      <Logo />
      <h1 className="title mt-12 text-4xl sm:text-[44px]">Privacy</h1>
      <p className="mt-4 text-[16px] text-muted-foreground">Your calls are recorded so you can replay them and get a report.</p>
      {sections.map(({ title, items }) => (
        <section key={title} className="mt-10">
          <h2 className="text-[18px] font-medium">{title}</h2>
          <ul className="mt-3 flex list-disc flex-col gap-2 pl-5 text-[15px] leading-relaxed text-muted-foreground">
            {items.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </section>
      ))}
      <p className="mt-12 text-[13px] text-muted-foreground">Updated 30 December 2026</p>
    </main>
  );
}

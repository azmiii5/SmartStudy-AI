import type { EducationLevel, ExplanationStyle } from '../types';

export const EDUCATION_LEVELS: EducationLevel[] = [
  'SD',
  'SMP',
  'SMA',
  'SMK',
  'Perguruan Tinggi',
];

export const GRADES_BY_LEVEL: Record<EducationLevel, string[]> = {
  SD: ['Kelas 1', 'Kelas 2', 'Kelas 3', 'Kelas 4', 'Kelas 5', 'Kelas 6'],
  SMP: ['Kelas 7', 'Kelas 8', 'Kelas 9'],
  SMA: ['Kelas 10', 'Kelas 11', 'Kelas 12'],
  SMK: ['Kelas 10', 'Kelas 11', 'Kelas 12'],
  'Perguruan Tinggi': [
    'Semester 1-2',
    'Semester 3-4',
    'Semester 5-6',
    'Semester 7+',
  ],
};

export const POPULAR_SUBJECTS: string[] = [
  'Matematika',
  'Fisika',
  'Kimia',
  'Biologi',
  'Bahasa Indonesia',
  'Bahasa Inggris',
  'Informatika / Pemrograman',
  'Sejarah',
  'Ekonomi',
  'Geografi',
  'Sosiologi',
  'IPA Terpadu',
  'IPS Terpadu',
];

export const EXPLANATION_STYLES: Array<{
  value: ExplanationStyle;
  label: string;
  description: string;
}> = [
  {
    value: 'sederhana',
    label: 'Sederhana',
    description: 'Analogi ringan & bahasa sehari-hari',
  },
  {
    value: 'detail',
    label: 'Detail',
    description: 'Pembahasan mendalam beserta teori & konsep',
  },
  {
    value: 'bertahap',
    label: 'Bertahap',
    description: 'Langkah demi langkah terstruktur',
  },
  {
    value: 'dengan_contoh',
    label: 'Dengan Contoh',
    description: 'Konsep disertai contoh soal atau kasus nyata',
  },
];

export const ACTIVITY_LABELS: Record<string, string> = {
  tutor: 'AI Tutor',
  summary: 'Smart Summary',
  quiz: 'Quiz Generator',
  flashcard: 'Flashcards',
  learning_path: 'Learning Path',
  planner: 'Study Planner',
  daily_challenge: 'Daily Challenge',
};

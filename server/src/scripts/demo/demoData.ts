/**
 * Content of the demo clinic: the team, the patients and the treatment
 * protocols their files are built from. Names and phone numbers are made up;
 * every e-mail uses the reserved example.com domain so nothing can ever be
 * sent to a real person.
 */
import type { Permission } from '../../config/permissions.js';
import type { Language } from '../../models/User.js';

export { DEMO_PASSWORD } from '../../config/demo.js';

export interface DemoStaff {
  key: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  gender: 'female' | 'male';
  permissions: Permission[];
}

export const ADMIN_PROFILE = {
  firstName: 'Hela',
  lastName: 'Karoui',
  email: 'hela.karoui@example.com',
  phone: '+21698111222',
  gender: 'female' as const,
};

export const STAFF: DemoStaff[] = [
  {
    key: 'sonia',
    firstName: 'Sonia',
    lastName: 'Trabelsi',
    email: 'sonia.trabelsi@example.com',
    phone: '+21622345678',
    gender: 'female',
    // Front desk: patients, agenda and billing, no clinical notes.
    permissions: ['patients.read', 'patients.write', 'schedule.read', 'appointments.read', 'appointments.write', 'billing.read', 'billing.write'],
  },
  {
    key: 'youssef',
    firstName: 'Youssef',
    lastName: 'Gharbi',
    email: 'youssef.gharbi@example.com',
    phone: '+21655432109',
    gender: 'male',
    // Assistant physiotherapist: clinical work, no billing.
    permissions: ['patients.read', 'schedule.read', 'appointments.read', 'appointments.write', 'sessions.read', 'sessions.write'],
  },
];

/** One phase of a protocol, with the notes a session in that phase typically gets. */
export interface ProtocolPhase {
  title: string;
  description: string;
  sessions: number;
  nextStep: string;
  notes: { summary: string; homeExercises: string }[];
}

export interface Protocol {
  title: string;
  condition: string;
  injuryKey?: string;
  goals: string;
  /** Price of one session in millimes. */
  price: number;
  /** Typical pain at the first and the last session (0-10). */
  pain: [number, number];
  sessionsPerWeek: number;
  phases: ProtocolPhase[];
  privateNotes?: string;
}

export const PROTOCOLS = {
  acl: {
    title: 'Rééducation après ligamentoplastie du LCA',
    condition: 'Rupture du ligament croisé antérieur, ligamentoplastie DIDT',
    injuryKey: 'ligament-croise-anterieur',
    goals: 'Extension complète et flexion à 130°, marche sans boiterie, reprise de la course au 4e mois et retour au sport en pivot vers 9 mois.',
    price: 35_000,
    pain: [6, 1],
    sessionsPerWeek: 3,
    phases: [
      {
        title: 'Protection et extension',
        description: 'Diminuer l’épanchement, retrouver l’extension complète et réveiller le quadriceps.',
        sessions: 8,
        nextStep: 'Glaçage 3 fois par jour et travail d’extension à la maison : l’objectif est un genou bien droit avant la fin du mois.',
        notes: [
          { summary: 'Drainage, mobilisation passive 0–70°, contractions statiques du quadriceps. Genou encore gonflé.', homeExercises: 'Glaçage 20 min ×3/j. Talon sur rouleau 10 min ×3/j. Contractions du quadriceps 3×20.' },
          { summary: 'Flexion à 85°, extension à −3°. Électrostimulation du quadriceps, marche avec deux cannes.', homeExercises: 'Glissements du talon 3×15. Extension passive talon surélevé 10 min ×3/j.' },
          { summary: 'Extension complète obtenue. Flexion 100°. Début du vélo sans résistance.', homeExercises: 'Vélo d’appartement 10 min sans résistance. Montées sur pointes 3×15.' },
        ],
      },
      {
        title: 'Renforcement',
        description: 'Marche sans cannes, renforcement en chaîne fermée et proprioception statique.',
        sessions: 10,
        nextStep: 'Continuer le vélo tous les jours et les exercices d’équilibre sur une jambe.',
        notes: [
          { summary: 'Marche sans cannes, sans boiterie. Presse 0–60°, mini-squats, appui unipodal yeux ouverts.', homeExercises: 'Mini-squats 3×15. Appui unipodal 4×30 s. Vélo 20 min.' },
          { summary: 'Flexion 125°. Step-up et fentes avant contrôlées. Proprioception sur plateau instable.', homeExercises: 'Step-up 3×12 chaque jambe. Équilibre sur coussin 4×30 s.' },
          { summary: 'Bon contrôle du genou en squat. Début du travail excentrique des ischio-jambiers.', homeExercises: 'Pont fessier unipodal 3×12. Squats 3×15. Vélo 25 min avec résistance légère.' },
        ],
      },
      {
        title: 'Course et proprioception dynamique',
        description: 'Reprise progressive de la course, sauts bipodaux puis unipodaux.',
        sessions: 8,
        nextStep: 'Footing de 15 minutes sur terrain plat, un jour sur deux, sans douleur le lendemain.',
        notes: [
          { summary: 'Test de saut : symétrie 78 %. Course sur tapis 2×5 min. Sauts bipodaux réceptions contrôlées.', homeExercises: 'Footing 10 min sur terrain plat, un jour sur deux.' },
          { summary: 'Pliométrie légère, changements de direction à 45°. Pas de gonflement après l’effort.', homeExercises: 'Corde à sauter 3×1 min. Fentes sautées 3×8.' },
        ],
      },
      {
        title: 'Retour au sport',
        description: 'Réathlétisation spécifique et tests de retour au sport.',
        sessions: 4,
        nextStep: 'Reprise de l’entraînement collectif sans contact, puis tests de retour au sport.',
        notes: [
          { summary: 'Tests isocinétiques : déficit quadriceps 12 %. Exercices spécifiques au football.', homeExercises: 'Programme de prévention FIFA 11+ trois fois par semaine.' },
        ],
      },
    ],
    privateNotes: 'Chirurgien : Dr Ben Ammar. Contrôle chirurgical prévu à 3 mois.',
  },
  ankle: {
    title: 'Rééducation entorse de la cheville',
    condition: 'Entorse du ligament latéral externe, cheville gauche (grade II)',
    injuryKey: 'entorse-de-la-cheville',
    goals: 'Marche normale sans douleur, proprioception symétrique et reprise du sport sans récidive.',
    price: 35_000,
    pain: [5, 0],
    sessionsPerWeek: 2,
    phases: [
      {
        title: 'Diminuer la douleur et l’œdème',
        description: 'Drainage, mobilisation douce et reprise de l’appui.',
        sessions: 3,
        nextStep: 'Surélever la jambe le soir et porter la chevillère pour marcher.',
        notes: [
          { summary: 'Œdème modéré en regard du LTFA. Drainage, mobilisation en flexion dorsale, appui partiel.', homeExercises: 'Alphabet avec le pied 2×/jour. Glaçage 15 min après la marche.' },
        ],
      },
      {
        title: 'Proprioception et renforcement',
        description: 'Travail d’équilibre de plus en plus difficile, renforcement des péroniers.',
        sessions: 5,
        nextStep: 'Exercices d’équilibre sur une jambe tous les jours, yeux fermés quand c’est facile.',
        notes: [
          { summary: 'Appui unipodal stable 30 s. Renforcement des péroniers à l’élastique, plateau de Freeman.', homeExercises: 'Élastique en éversion 3×15. Appui unipodal 4×30 s.' },
          { summary: 'Sauts bipodaux sans appréhension. Équilibre unipodal yeux fermés 20 s.', homeExercises: 'Appui unipodal yeux fermés 4×20 s. Montées sur pointes 3×20.' },
        ],
      },
      {
        title: 'Reprise sportive',
        description: 'Course, changements de direction et sauts unipodaux.',
        sessions: 2,
        nextStep: 'Reprise du sport avec la chevillère pendant encore 6 semaines.',
        notes: [{ summary: 'Course et pas chassés sans douleur. Sauts unipodaux contrôlés.', homeExercises: 'Programme de prévention : 10 min avant chaque entraînement.' }],
      },
    ],
  },
  lowBack: {
    title: 'Prise en charge de la lombalgie',
    condition: 'Lombalgie commune chronique, poste de travail assis',
    injuryKey: 'lombalgie',
    goals: 'Réduire la douleur, reprendre confiance dans le mouvement et tenir une journée de travail sans gêne.',
    price: 35_000,
    pain: [7, 2],
    sessionsPerWeek: 2,
    phases: [
      {
        title: 'Soulager et comprendre',
        description: 'Thérapie manuelle, éducation sur la douleur et mobilité douce.',
        sessions: 4,
        nextStep: 'Marcher 20 minutes par jour et faire une pause active toutes les heures au bureau.',
        notes: [
          { summary: 'Douleur lombaire basse sans irradiation. Mobilisations, étirements doux, explications sur la lombalgie commune.', homeExercises: 'Bascule du bassin 2×15. Chat-vache 2×10. Marche 20 min.' },
          { summary: 'Mieux au réveil. Travail de mobilité en flexion et rotation, respiration.', homeExercises: 'Rotations allongé 2×10 de chaque côté. Pause active toutes les heures.' },
        ],
      },
      {
        title: 'Renforcement et gainage',
        description: 'Gainage progressif, renforcement des fessiers et apprentissage des gestes du quotidien.',
        sessions: 8,
        nextStep: 'Gainage et pont fessier 4 fois par semaine, le programme est sur la feuille remise en séance.',
        notes: [
          { summary: 'Gainage ventral 3×20 s, pont fessier, bird-dog. Bonne tolérance.', homeExercises: 'Gainage 3×20 s. Pont fessier 3×12. Bird-dog 2×10.' },
          { summary: 'Apprentissage du ramassage d’objet et du port de charge. Gainage latéral.', homeExercises: 'Gainage latéral 3×15 s chaque côté. Squats au poids du corps 3×12.' },
          { summary: 'Plus de douleur au travail. Progression des charges, souplesse des ischio-jambiers.', homeExercises: 'Programme complet 4×/semaine, 25 min.' },
        ],
      },
      {
        title: 'Autonomie',
        description: 'Programme à faire seul et prévention des récidives.',
        sessions: 3,
        nextStep: 'Continuer le programme seul et reprendre une activité régulière (natation ou marche rapide).',
        notes: [{ summary: 'Patient autonome sur son programme. Conseils de reprise de la natation.', homeExercises: 'Natation 2×/semaine. Programme d’entretien 3×/semaine.' }],
      },
    ],
    privateNotes: 'Pas de drapeau rouge au bilan. Kinésiophobie importante au départ (score Tampa 44).',
  },
  shoulder: {
    title: 'Rééducation de l’épaule (coiffe des rotateurs)',
    condition: 'Tendinopathie du supra-épineux, épaule droite',
    injuryKey: 'epaule-coiffe-des-rotateurs',
    goals: 'Lever le bras sans douleur, dormir sur le côté droit et reprendre le travail en hauteur.',
    price: 35_000,
    pain: [6, 1],
    sessionsPerWeek: 2,
    phases: [
      {
        title: 'Calmer et mobiliser',
        description: 'Diminuer la douleur et retrouver l’amplitude sans forcer.',
        sessions: 5,
        nextStep: 'Éviter les gestes bras levé au-dessus de l’épaule pendant 3 semaines.',
        notes: [
          { summary: 'Arc douloureux 70–120°. Mobilisation passive, recentrage de la tête humérale.', homeExercises: 'Pendulaire 3×1 min. Auto-mobilisation avec bâton 2×10.' },
          { summary: 'Élévation 150° sans douleur. Début des exercices isométriques.', homeExercises: 'Isométrie rotation externe 5×10 s.' },
        ],
      },
      {
        title: 'Renforcement de la coiffe',
        description: 'Renforcement progressif des rotateurs et des stabilisateurs de l’omoplate.',
        sessions: 8,
        nextStep: 'Exercices à l’élastique tous les deux jours, sans dépasser une douleur de 3 sur 10.',
        notes: [
          { summary: 'Rotation externe à l’élastique, travail des fixateurs de l’omoplate. Douleur 2/10 à l’effort.', homeExercises: 'Élastique rotation externe 3×15. Rowing 3×12.' },
          { summary: 'Élévation complète. Renforcement excentrique, travail bras au-dessus de la tête.', homeExercises: 'Excentrique supra-épineux 3×12. Pompes contre le mur 3×10.' },
        ],
      },
      {
        title: 'Reprise des gestes du travail',
        description: 'Gestes professionnels en hauteur et port de charges.',
        sessions: 2,
        nextStep: 'Reprise du travail en hauteur avec pauses régulières.',
        notes: [{ summary: 'Simulation des gestes de travail en hauteur. Pas de douleur.', homeExercises: 'Programme d’entretien 3×/semaine.' }],
      },
    ],
  },
  knee: {
    title: 'Rééducation après prothèse totale de genou',
    condition: 'Prothèse totale du genou gauche',
    injuryKey: 'prothese-de-genou-ou-de-hanche',
    goals: 'Flexion à 110°, marche sans canne et monter les escaliers en alternant les pieds.',
    price: 35_000,
    pain: [6, 2],
    sessionsPerWeek: 3,
    phases: [
      {
        title: 'Récupérer la mobilité',
        description: 'Flexion et extension du genou, diminution de l’œdème, marche avec cannes.',
        sessions: 9,
        nextStep: 'Exercices de flexion trois fois par jour et glaçage après la marche.',
        notes: [
          { summary: 'Flexion 80°, extension −5°. Arthromoteur, drainage, travail de la marche avec deux cannes.', homeExercises: 'Flexion assis sur chaise 3×15. Glaçage 20 min ×3/j.' },
          { summary: 'Flexion 95°. Marche avec une canne à l’intérieur. Vélo à petite amplitude.', homeExercises: 'Vélo 10 min. Extension talon surélevé 10 min ×2/j.' },
        ],
      },
      {
        title: 'Renforcement et autonomie',
        description: 'Renforcement du quadriceps, marche sans canne, escaliers.',
        sessions: 10,
        nextStep: 'Marche quotidienne de 30 minutes et escaliers en alternant les pieds.',
        notes: [
          { summary: 'Flexion 108°. Marche sans canne sur terrain plat. Travail des escaliers.', homeExercises: 'Montée de marche 3×10. Marche 20 min.' },
          { summary: 'Bon équilibre. Relevé du sol travaillé. Renforcement en chaîne fermée.', homeExercises: 'Assis-debout 3×12. Équilibre près d’un appui 4×30 s.' },
        ],
      },
    ],
    privateNotes: 'Diabète de type 2 équilibré. Anticoagulant jusqu’à J+35.',
  },
  neck: {
    title: 'Rééducation des cervicalgies',
    condition: 'Cervicalgie posturale avec céphalées de tension',
    goals: 'Moins de maux de tête, mobilité du cou complète et bonne posture au travail.',
    price: 35_000,
    pain: [5, 1],
    sessionsPerWeek: 1,
    phases: [
      {
        title: 'Soulager',
        description: 'Massage, mobilisations et relâchement des trapèzes.',
        sessions: 3,
        nextStep: 'Régler la hauteur de l’écran à hauteur des yeux et faire les étirements le soir.',
        notes: [{ summary: 'Contractures des trapèzes supérieurs. Massage, mobilisations cervicales douces.', homeExercises: 'Étirement des trapèzes 3×30 s. Rétraction du menton 2×10.' }],
      },
      {
        title: 'Posture et renforcement',
        description: 'Renforcement des muscles profonds du cou et ergonomie.',
        sessions: 5,
        nextStep: 'Exercices de posture deux fois par jour et pauses écran toutes les 45 minutes.',
        notes: [
          { summary: 'Renforcement des fléchisseurs profonds, travail scapulaire. Moins de céphalées cette semaine.', homeExercises: 'Fléchisseurs profonds 10×10 s. Rowing élastique 3×12.' },
        ],
      },
    ],
  },
  neuro: {
    title: 'Rééducation neurologique après AVC',
    condition: 'Hémiparésie droite après AVC ischémique',
    goals: 'Marche autonome à l’intérieur, transferts seul et utilisation de la main droite pour les gestes simples.',
    price: 45_000,
    pain: [2, 1],
    sessionsPerWeek: 3,
    phases: [
      {
        title: 'Transferts et équilibre',
        description: 'Transferts lit-fauteuil, équilibre assis et debout.',
        sessions: 12,
        nextStep: 'Se lever du fauteuil cinq fois de suite, deux fois par jour, avec un proche à côté.',
        notes: [
          { summary: 'Transferts avec aide légère. Équilibre debout entre les barres parallèles 2 min.', homeExercises: 'Assis-debout accompagné 2×5. Mobilisation de la main droite 10 min.' },
          { summary: 'Transfert seul avec appui. Travail du schéma de marche, contrôle du genou droit.', homeExercises: 'Marche accompagnée dans le couloir 3×/jour.' },
        ],
      },
      {
        title: 'Marche et motricité de la main',
        description: 'Marche avec canne tripode, préhension fine.',
        sessions: 16,
        nextStep: 'Marche avec la canne dans la maison et exercices de la main avec la pâte.',
        notes: [
          { summary: 'Marche 40 m avec canne tripode. Préhension globale de la main droite possible.', homeExercises: 'Pâte à malaxer 10 min ×2/j. Marche avec canne 3×/jour.' },
          { summary: 'Montée de 4 marches avec rampe. Pince pouce-index possible avec effort.', homeExercises: 'Ramasser des pièces 10 min. Marche 10 min ×2/j.' },
        ],
      },
    ],
    privateNotes: 'Suivi neurologique au CHU. Aidante principale : sa fille (Ines).',
  },
  elbow: {
    title: 'Rééducation de l’épicondylite',
    condition: 'Épicondylite latérale du coude droit (tennis elbow)',
    goals: 'Saisir et porter sans douleur, reprendre le padel.',
    price: 35_000,
    pain: [5, 1],
    sessionsPerWeek: 2,
    phases: [
      {
        title: 'Soulager et renforcer',
        description: 'Massage transverse profond, renforcement excentrique des extenseurs.',
        sessions: 8,
        nextStep: 'Exercices excentriques avec une bouteille d’eau d’un litre, une fois par jour.',
        notes: [
          { summary: 'Douleur à la préhension. Massage transverse profond, étirement des épicondyliens.', homeExercises: 'Excentrique poignet 3×15 avec 1 kg. Étirement 3×30 s.' },
          { summary: 'Douleur 2/10 à la préhension. Progression de la charge, travail de la prise de raquette.', homeExercises: 'Excentrique 3×15 avec 2 kg. Pince à linge 2×20.' },
        ],
      },
    ],
  },
  wrist: {
    title: 'Rééducation après fracture du poignet',
    condition: 'Fracture de l’extrémité inférieure du radius, après 6 semaines de plâtre',
    goals: 'Retrouver la mobilité du poignet et la force de la main pour les gestes du quotidien.',
    price: 35_000,
    pain: [4, 0],
    sessionsPerWeek: 2,
    phases: [
      {
        title: 'Mobilité',
        description: 'Récupérer la flexion, l’extension et la rotation de l’avant-bras.',
        sessions: 5,
        nextStep: 'Bains écossais le matin et exercices de mobilité trois fois par jour.',
        notes: [{ summary: 'Raideur à la sortie du plâtre. Mobilisations, bain écossais, travail de la prono-supination.', homeExercises: 'Mobilité du poignet 3×10 dans chaque direction, 3 fois par jour.' }],
      },
      {
        title: 'Force et dextérité',
        description: 'Renforcement de la prise et des gestes fins.',
        sessions: 5,
        nextStep: 'Exercices avec la balle en mousse et reprise progressive de la cuisine et du ménage.',
        notes: [{ summary: 'Force de préhension 70 % du côté sain. Exercices de dextérité.', homeExercises: 'Balle en mousse 3×20. Prise de petits objets 10 min.' }],
      },
    ],
  },
} satisfies Record<string, Protocol>;

export type ProtocolKey = keyof typeof PROTOCOLS;

/**
 * Where a patient is in their care:
 * - active: in treatment, with upcoming sessions
 * - completed: finished recently
 * - new: first appointment requested, no plan yet
 */
export interface DemoPatient {
  firstName: string;
  lastName: string;
  gender: 'female' | 'male';
  birthYear: number;
  phone: string;
  email?: string;
  language: Language;
  protocol?: ProtocolKey;
  stage: 'active' | 'completed' | 'new' | 'paused';
  /** Sessions already done (for completed patients: all of them). */
  sessionsDone: number;
  /** Bills grouped by this many sessions (1 = billed every session). */
  billEvery: number;
  /** Booking habits: ISO weekdays and local start time. */
  days: number[];
  time: string;
  isActive?: boolean;
  /** Who usually treats the patient. */
  therapist?: 'admin' | 'youssef';
}

export const PATIENTS: DemoPatient[] = [
  { firstName: 'Amine', lastName: 'Ben Salah', gender: 'male', birthYear: 1997, phone: '+21698765432', email: 'amine.bensalah@example.com', language: 'fr', protocol: 'acl', stage: 'active', sessionsDone: 16, billEvery: 4, days: [1, 3, 5], time: '09:00' },
  { firstName: 'Mariem', lastName: 'Jebali', gender: 'female', birthYear: 1990, phone: '+21625111333', email: 'mariem.jebali@example.com', language: 'ar', protocol: 'lowBack', stage: 'active', sessionsDone: 9, billEvery: 1, days: [2, 4], time: '18:00' },
  { firstName: 'Hatem', lastName: 'Bouazizi', gender: 'male', birthYear: 1958, phone: '+21697222444', language: 'ar', protocol: 'knee', stage: 'active', sessionsDone: 12, billEvery: 10, days: [1, 3, 5], time: '10:00', therapist: 'youssef' },
  { firstName: 'Salma', lastName: 'Ferchichi', gender: 'female', birthYear: 2001, phone: '+21654333555', email: 'salma.ferchichi@example.com', language: 'fr', protocol: 'ankle', stage: 'active', sessionsDone: 6, billEvery: 1, days: [2, 4], time: '17:00' },
  { firstName: 'Karim', lastName: 'Mansouri', gender: 'male', birthYear: 1979, phone: '+21698444666', email: 'karim.mansouri@example.com', language: 'fr', protocol: 'shoulder', stage: 'active', sessionsDone: 7, billEvery: 4, days: [2, 4], time: '18:00' },
  { firstName: 'Fatma', lastName: 'Hamdi', gender: 'female', birthYear: 1949, phone: '+21671555777', language: 'ar', protocol: 'neuro', stage: 'active', sessionsDone: 20, billEvery: 10, days: [1, 3, 5], time: '11:00', therapist: 'youssef' },
  { firstName: 'Nour', lastName: 'Khelifi', gender: 'female', birthYear: 1994, phone: '+21629666888', email: 'nour.khelifi@example.com', language: 'en', protocol: 'neck', stage: 'active', sessionsDone: 4, billEvery: 1, days: [6], time: '10:00' },
  { firstName: 'Mohamed Ali', lastName: 'Saidi', gender: 'male', birthYear: 1986, phone: '+21652777999', email: 'medali.saidi@example.com', language: 'fr', protocol: 'elbow', stage: 'active', sessionsDone: 5, billEvery: 4, days: [2, 4], time: '17:00' },
  { firstName: 'Ines', lastName: 'Chaabane', gender: 'female', birthYear: 1972, phone: '+21623888111', language: 'fr', protocol: 'wrist', stage: 'active', sessionsDone: 3, billEvery: 1, days: [1, 3], time: '08:00' },
  { firstName: 'Walid', lastName: 'Ben Youssef', gender: 'male', birthYear: 1983, phone: '+21698999222', email: 'walid.benyoussef@example.com', language: 'fr', protocol: 'lowBack', stage: 'active', sessionsDone: 11, billEvery: 4, days: [2, 4], time: '16:00' },
  { firstName: 'Yasmine', lastName: 'Gharsallah', gender: 'female', birthYear: 1999, phone: '+21655123987', email: 'yasmine.gharsallah@example.com', language: 'en', protocol: 'ankle', stage: 'completed', sessionsDone: 10, billEvery: 1, days: [1, 3], time: '09:00' },
  { firstName: 'Slim', lastName: 'Riahi', gender: 'male', birthYear: 1965, phone: '+21697321654', language: 'ar', protocol: 'shoulder', stage: 'completed', sessionsDone: 15, billEvery: 10, days: [2, 4], time: '15:00' },
  { firstName: 'Rania', lastName: 'Dridi', gender: 'female', birthYear: 1988, phone: '+21628456123', email: 'rania.dridi@example.com', language: 'fr', protocol: 'neck', stage: 'paused', sessionsDone: 3, billEvery: 1, days: [6], time: '09:00' },
  { firstName: 'Anis', lastName: 'Zouari', gender: 'male', birthYear: 2004, phone: '+21651987654', email: 'anis.zouari@example.com', language: 'fr', protocol: 'acl', stage: 'active', sessionsDone: 5, billEvery: 4, days: [1, 3, 5], time: '11:00' },
  { firstName: 'Leila', lastName: 'Ben Amor', gender: 'female', birthYear: 1961, phone: '+21698147258', language: 'ar', protocol: 'knee', stage: 'completed', sessionsDone: 19, billEvery: 10, days: [1, 3, 5], time: '10:00', therapist: 'youssef' },
  { firstName: 'Omar', lastName: 'Kefi', gender: 'male', birthYear: 1992, phone: '+21622369147', email: 'omar.kefi@example.com', language: 'fr', stage: 'new', sessionsDone: 0, billEvery: 1, days: [2], time: '18:00' },
  { firstName: 'Sarra', lastName: 'Mejri', gender: 'female', birthYear: 1996, phone: '+21654789321', email: 'sarra.mejri@example.com', language: 'ar', stage: 'new', sessionsDone: 0, billEvery: 1, days: [4], time: '17:00' },
  { firstName: 'Bilel', lastName: 'Hammami', gender: 'male', birthYear: 1977, phone: '+21698258369', language: 'fr', protocol: 'elbow', stage: 'completed', sessionsDone: 8, billEvery: 4, days: [2], time: '14:00', isActive: false },
];

/** Notes patients leave when they request a slot. */
export const REQUEST_NOTES = [
  'Première séance, j’apporte l’ordonnance et l’IRM.',
  'Je peux venir un peu plus tôt si un créneau se libère.',
  'J’ai une douleur au genou depuis le match de dimanche.',
  undefined,
  undefined,
];

export const CANCEL_REASONS = ['Empêchement professionnel', 'Malade, je préfère décaler', undefined];

export const CLINIC = {
  clinicName: 'Cabinet Démo',
  clinicNameAr: 'عيادة تجريبية',
  clinicAddress: '15 avenue Habib Bourguiba, 2078 La Marsa',
  clinicPhone: '+216 71 000 000',
  clinicEmail: 'contact@example.com',
  taxId: '1234567/A/M/000',
  defaultSessionPrice: 35_000,
};

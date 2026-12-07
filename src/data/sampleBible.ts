export interface BibleVerse {
  verse: number;
  text: string;
}

export interface BibleChapter {
  chapter: number;
  verses: BibleVerse[];
}

export interface BibleBook {
  id: string;
  name: string;
  aliases: string[];
  chapters: BibleChapter[];
}

export interface BibleVersion {
  id: string;
  name: string;
  language: string;
  books: BibleBook[];
}

export const SAMPLE_BIBLE_VERSIONS: BibleVersion[] = [
  {
    id: "RVR1960",
    name: "Reina-Valera 1960",
    language: "es",
    books: [
      {
        id: "GEN",
        name: "Génesis",
        aliases: ["genesis", "gen", "gn"],
        chapters: [
          {
            chapter: 1,
            verses: [
              { verse: 1, text: "En el principio creó Dios los cielos y la tierra." },
              { verse: 2, text: "Y la tierra estaba desordenada y vacía, y las tinieblas estaban sobre la faz del abismo, y el Espíritu de Dios se movía sobre la faz de las aguas." },
              { verse: 3, text: "Y dijo Dios: Sea la luz; y fue la luz." },
            ],
          },
          {
            chapter: 2,
            verses: [
              { verse: 1, text: "Fueron, pues, acabados los cielos y la tierra, y todo el ejército de ellos." },
              { verse: 2, text: "Y acabó Dios en el día séptimo la obra que hizo; y reposó el día séptimo de toda la obra que hizo." },
              { verse: 3, text: "Y bendijo Dios al día séptimo, y lo santificó, porque en él reposó de toda la obra que había hecho en la creación." },
              { verse: 4, text: "Estos son los orígenes de los cielos y de la tierra cuando fueron creados, el día que Jehová Dios hizo la tierra y los cielos." },
            ],
          },
        ],
      },
      {
        id: "PSA",
        name: "Salmos",
        aliases: ["salmos", "salmo", "sal", "ps"],
        chapters: [
          {
            chapter: 23,
            verses: [
              { verse: 1, text: "Jehová es mi pastor; nada me faltará." },
              { verse: 2, text: "En lugares de delicados pastos me hará descansar; junto a aguas de reposo me pastoreará." },
              { verse: 3, text: "Confortará mi alma; me guiará por sendas de justicia por amor de su nombre." },
              { verse: 4, text: "Aunque ande en valle de sombra de muerte, no temeré mal alguno, porque tú estarás conmigo; tu vara y tu cayado me infundirán aliento." },
              { verse: 5, text: "Aderezas mesa delante de mí en presencia de mis angustiadores; unges mi cabeza con aceite; mi copa está rebosando." },
              { verse: 6, text: "Ciertamente el bien y la misericordia me seguirán todos los días de mi vida, y en la casa de Jehová moraré por largos días." },
            ],
          },
        ],
      },
      {
        id: "JHN",
        name: "Juan",
        aliases: ["juan", "jn", "jhn"],
        chapters: [
          {
            chapter: 3,
            verses: [
              { verse: 16, text: "Porque de tal manera amó Dios al mundo, que ha dado a su Hijo unigénito, para que todo aquel que en él cree, no se pierda, mas tenga vida eterna." },
              { verse: 17, text: "Porque no envió Dios a su Hijo al mundo para condenar al mundo, sino para que el mundo sea salvo por él." },
            ],
          },
        ],
      },
    ],
  },
  {
    id: "NVI",
    name: "Nueva Versión Internacional",
    language: "es",
    books: [
      {
        id: "GEN",
        name: "Génesis",
        aliases: ["genesis", "gen", "gn"],
        chapters: [
          {
            chapter: 1,
            verses: [
              { verse: 1, text: "Dios, en el principio, creó los cielos y la tierra." },
              { verse: 2, text: "La tierra era un caos total, las tinieblas cubrían el abismo, y el Espíritu de Dios iba y venía sobre la superficie de las aguas." },
              { verse: 3, text: "Y dijo Dios: «¡Que exista la luz!» Y la luz llegó a existir." },
            ],
          },
          {
            chapter: 2,
            verses: [
              { verse: 1, text: "Así quedaron terminados los cielos y la tierra, y todo lo que hay en ellos." },
              { verse: 2, text: "Al llegar el séptimo día, Dios descansó porque había terminado la obra que había emprendido." },
              { verse: 3, text: "Dios bendijo el séptimo día y lo santificó, porque en ese día descansó de toda su obra creadora." },
              { verse: 4, text: "Esta es la historia de la creación de los cielos y la tierra. Cuando Dios el Señor hizo la tierra y los cielos." },
            ],
          },
        ],
      },
      {
        id: "PSA",
        name: "Salmos",
        aliases: ["salmos", "salmo", "sal", "ps"],
        chapters: [
          {
            chapter: 23,
            verses: [
              { verse: 1, text: "El Señor es mi pastor, nada me falta." },
              { verse: 2, text: "En verdes pastos me hace descansar. Junto a tranquilas aguas me conduce." },
              { verse: 3, text: "Me infunde nuevas fuerzas. Me guía por sendas de justicia por amor a su nombre." },
              { verse: 4, text: "Aun si voy por valles tenebrosos, no temo peligro alguno porque tú estás a mi lado; tu vara de pastor me reconforta." },
              { verse: 5, text: "Dispones ante mí un banquete en presencia de mis enemigos. Has ungido con perfume mi cabeza; has llenado mi copa a rebosar." },
              { verse: 6, text: "La bondad y el amor me seguirán todos los días de mi vida; y en la casa del Señor habitaré para siempre." },
            ],
          },
        ],
      },
      {
        id: "JHN",
        name: "Juan",
        aliases: ["juan", "jn", "jhn"],
        chapters: [
          {
            chapter: 3,
            verses: [
              { verse: 16, text: "Porque tanto amó Dios al mundo que dio a su Hijo unigénito, para que todo el que cree en él no se pierda, sino que tenga vida eterna." },
              { verse: 17, text: "Dios no envió a su Hijo al mundo para condenar al mundo, sino para salvarlo por medio de él." },
            ],
          },
        ],
      },
    ],
  },
];

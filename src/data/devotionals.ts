import type { BibleTranslation, DevotionalEntry } from "../types";

export interface TranslationOption {
  id: BibleTranslation;
  shortName: string;
  fullName: string;
  editorialNote: string;
  sampleReference: string;
  sampleText: string;
}

export const TRANSLATION_OPTIONS: TranslationOption[] = [
  {
    id: "RVR1960",
    shortName: "RVR1960",
    fullName: "Reina-Valera 1960",
    editorialNote: "Cadencia clásica, léxico tradicional e histórico en español.",
    sampleReference: "Juan 1:14",
    sampleText:
      "Y aquel Verbo fue hecho carne, y habitó entre nosotros, lleno de gracia y de verdad.",
  },
  {
    id: "NVI",
    shortName: "NVI",
    fullName: "Nueva Versión Internacional",
    editorialNote: "Claridad contemporánea equilibrada entre fidelidad y fluidez.",
    sampleReference: "Juan 1:14",
    sampleText:
      "Y el Verbo se hizo hombre y habitó entre nosotros, lleno de gracia y de verdad.",
  },
  {
    id: "LBLA",
    shortName: "LBLA",
    fullName: "La Biblia de las Américas",
    editorialNote: "Precisión literal orientada al estudio cuidadoso del texto.",
    sampleReference: "Juan 1:14",
    sampleText:
      "Y el Verbo se hizo carne, y habitó entre nosotros, lleno de gracia y de verdad.",
  },
];

export const DEVOTIONALS: DevotionalEntry[] = [
  {
    id: "galilea-calma",
    dayLabel: "Hoy",
    dateLabel: "15 de diciembre",
    title: "La barca en el mar de Galilea",
    subtitle: "Cuando el descanso en la popa desafía la tormenta repentina",
    reference: "Marcos 4:37-40",
    readTime: "4 min de lectura",
    location: "Lago de Kineret, Galilea",
    verses: {
      RVR1960:
        "Pero se levantó una gran tempestad de viento, y echaba las olas en la barca, de tal manera que ya se anegaba. Y él estaba en la popa, durmiendo sobre un cabezal.",
      NVI: "En esto se desató una fuerte tormenta, y las olas azotaban la barca, tanto que ya se inundaba. Jesús, mientras tanto, estaba en la popa, durmiendo sobre un cojín.",
      LBLA: "Y se levantó una gran tempestad de viento, y las olas se echaban sobre la barca tanto que ya se anegaba. Él mismo estaba en la popa, durmiendo sobre una almohada.",
    },
    historicalFactTitle: "La barca del siglo I hallada en Ginosar",
    historicalFact:
      "En 1986, durante una sequía en el mar de Galilea, apareció en el lodo cerca de Magdala una embarcación pesquera de cedro y roble fechada entre el 100 a.C. y el 70 d.C. Con unos 8,2 metros de eslora, tenía espacio justo para unos trece ocupantes y un pequeño banco elevado en la popa donde el timonel o un viajero agotado podía recostarse sobre los cojines de lastre.",
    reflectionParagraphs: [
      "El lago de Galilea se encuentra a más de doscientos metros bajo el nivel del mar, rodeado de cañones y colinas escarpadas. Cuando el aire fresco desciende desde las alturas del Golán hacia la cuenca cálida del agua, las borrascas surgen en cuestión de minutos, sorprendiendo incluso a pescadores experimentados como Pedro, Andrés, Santiago y Juan.",
      "El contraste del relato no está en la ausencia de peligro, sino en la quietud de Jesús dentro de la misma embarcación. Dormir sobre el cabezal de la popa revela tanto su fatiga humana tras largas jornadas de enseñanza como una confianza serena en el Padre que no depende de la calma atmosférica.",
      "Para nuestra vida cotidiana, las tormentas no siempre anuncian abandono: muchas veces revelan dónde apoyamos nuestra seguridad cuando los remos dejan de ser suficientes.",
    ],
    prayerPrompt:
      "¿En qué situación actual estás midiendo la cercanía de Dios por la calma del entorno en lugar de su presencia en la barca?",
  },
  {
    id: "monte-bienaventuranzas",
    dayLabel: "Ayer",
    dateLabel: "14 de diciembre",
    title: "La ladera sobre Cafarnaún",
    subtitle: "Una inversión radical del honor y la dicha en el mundo antiguo",
    reference: "Mateo 5:3-6",
    readTime: "5 min de lectura",
    location: "Colina de las Bienaventuranzas, Galilea",
    verses: {
      RVR1960:
        "Bienaventurados los pobres en espíritu, porque de ellos es el reino de los cielos. Bienaventurados los que lloran, porque ellos recibirán consolación.",
      NVI: "Dichosos los pobres en espíritu, porque el reino de los cielos les pertenece. Dichosos los que lloran, porque serán consolados.",
      LBLA: "Bienaventurados los pobres en espíritu, pues de ellos es el reino de los cielos. Bienaventurados los que lloran, pues ellos serán consolados.",
    },
    historicalFactTitle: "Acústica natural en el anfiteatro de basalto",
    historicalFact:
      "Las pruebas acústicas modernas en la ensenada conocida como la Cala del Sembrador, al suroeste de Cafarnaún, muestran que una voz proyectada desde la orilla o la ladera inferior puede escucharse con nitidez por miles de personas gracias a la concavidad del terreno y la brisa constante del lago.",
    reflectionParagraphs: [
      "En el mundo grecorromano del siglo I, la palabra makarios —traducida como bienaventurado o dichoso— solía reservarse para los dioses o para quienes disfrutaban de linaje, riqueza y estabilidad política. Jesús toma ese término y lo coloca sobre quienes cargaban hambre, duelo y pequeñez.",
      "No se trata de idealizar la carencia material, sino de afirmar que el Reino irrumpe primero allí donde la autosuficiencia humana ha cedido paso a la apertura del corazón.",
      "Leer este sermón hoy invita a revisar qué definiciones de éxito seguimos venerando en silencio y qué promesas de consuelo dejamos en segundo plano.",
    ],
    prayerPrompt:
      "Escribe una breve reflexión sobre cómo cambia tu jornada cuando miras la fragilidad como un lugar de gracia.",
  },
  {
    id: "pozo-sicar",
    dayLabel: "13 dic",
    dateLabel: "13 de diciembre",
    title: "Mediodía junto al pozo de Jacob",
    subtitle: "Diálogo abierto más allá de fronteras culturales y religiosas",
    reference: "Juan 4:6-10",
    readTime: "4 min de lectura",
    location: "Sicar, Samaria",
    verses: {
      RVR1960:
        "Y estaba allí el pozo de Jacob. Entonces Jesús, cansado del camino, se sentó así junto al pozo. Era como la hora sexta.",
      NVI: "Allí estaba el pozo de Jacob. Jesús, fatigado del camino, se sentó junto al pozo. Era cerca del mediodía.",
      LBLA: "Y allí estaba el pozo de Jacob. Entonces Jesús, cansado del camino, se sentó junto al pozo. Era como la hora sexta.",
    },
    historicalFactTitle: "Un pozo excavado en roca viva de más de 30 metros",
    historicalFact:
      "A diferencia de los manantiales superficiales, el pozo atribuido a Jacob al pie del monte Gerizim desciende unos treinta y cinco metros en la roca caliza, alimentado por aguas subterráneas filtradas. Por eso la mujer samaritana señala con realismo que Jesús no traía cántaro ni cuerda para alcanzar el agua viva del fondo.",
    reflectionParagraphs: [
      "La hora sexta corresponde al mediodía, el tramo de mayor calor en la ruta entre Judea y Galilea. Llegar a esa hora y entablar conversación con una mujer samaritana rompía dos barreras sociales simultáneas.",
      "Al pedir agua antes de ofrecerla, Jesús se muestra vulnerable y cercano. No inicia el encuentro con un reproche ni con una lección distante, sino desde una necesidad humana compartida.",
      "Muchas conversaciones transformadoras comienzan precisamente cuando dejamos de apresurar el paso y escuchamos a quien ya estaba allí.",
    ],
    prayerPrompt:
      "¿A quién podrías escuchar hoy sin prisa ni prejuicios, reconociendo la sed profunda detrás de sus palabras?",
  },
  {
    id: "camino-emaus",
    dayLabel: "12 dic",
    dateLabel: "12 de diciembre",
    title: "Once kilómetros hacia Emaús",
    subtitle: "Reconocer al maestro en la Escritura abierta y el pan compartido",
    reference: "Lucas 24:28-32",
    readTime: "4 min de lectura",
    location: "Camino de Jerusalén a Emaús",
    verses: {
      RVR1960:
        "Y se decían el uno al otro: ¿No ardía nuestro corazón en nosotros, mientras nos hablaba en el camino, y cuando nos abría las Escrituras?",
      NVI: "Se dijeron el uno al otro: ¿No ardía nuestro corazón mientras conversaba con nosotros en el camino y nos explicaba las Escrituras?",
      LBLA: "Y se dijeron el uno al otro: ¿No ardía nuestro corazón dentro de nosotros mientras nos hablaba en el camino, cuando nos abría las Escrituras?",
    },
    historicalFactTitle: "Los sesenta estadios en la medida romana de Lucas",
    historicalFact:
      "Lucas mide la distancia entre Jerusalén y la aldea de Emaús en sesenta estadios, equivalente a unos once kilómetros o poco más de dos horas de caminata cuesta abajo por los valles de Judea. Era el trayecto natural para regresar a casa al caer la tarde tras la fiesta.",
    reflectionParagraphs: [
      "Cleofas y su acompañante caminaban decepcionados, repasando en voz alta cómo se habían desvanecido sus esperanzas. Jesús no los corrige al instante; camina a su ritmo y les pregunta qué vienen conversando.",
      "La fe madura rara vez nace de respuestas instantáneas. Con frecuencia crece mientras alguien camina a nuestro lado, relee con nosotros la historia completa y parte el pan en la mesa sencilla del atardecer.",
      "Cuando el día termina, vale la pena detenerse a recordar qué palabras encendieron una claridad serena en medio del cansancio.",
    ],
    prayerPrompt:
      "¿Qué pasaje o enseñanza ha reavivado tu esperanza recientemente en medio de la rutina?",
  },
];

export const INITIAL_STARTER_PROMPTS = [
  {
    title: "Cafarnaún y las casas de basalto",
    question: "¿Qué revela la arqueología sobre Cafarnaún y la llamada casa de Pedro en tiempos de Jesús?",
  },
  {
    title: "Arameo cotidiano en los Evangelios",
    question: "¿Por qué Jesús hablaba arameo y qué expresiones originales conservan los Evangelios?",
  },
  {
    title: "El contexto del Buen Samaritano",
    question: "¿Qué tensiones reales entre Judea y Samaria explican el impacto de la parábola del Buen Samaritano?",
  },
  {
    title: "Sinagogas de Galilea en el siglo I",
    question: "¿Cómo funcionaba una sinagoga en Galilea cuando Jesús leía y enseñaba los sábados?",
  },
];

export interface HourlyForecastPoint {
  hour: Date;
  precipitationProb: number;
  precipitationMm: number;
  cloudCover: number;
  humidity: number;
  pressure: number;
  dewpoint: number;
  temp: number;
  windSpeed: number;
  weatherCode: number;
  visibility: number | null;
}

export interface RainPrediction {
  risk_level: 'none' | 'very_low' | 'low' | 'medium' | 'high';
  risk_score: number;
  confidence: number;
  intensity: 'none' | 'light' | 'moderate' | 'heavy';
  message: string;
  umbrella_needed: boolean;
  max_prob: number;
  max_mm: number;
}

const RAINY_CODES = new Set([51, 53, 55, 61, 63, 65, 80, 81, 82, 95, 96, 99]);
const DRIZZLE_CODES = new Set([51, 53, 55]);
const HEAVY_RAIN_CODES = new Set([65, 82, 95, 96, 99]);
const PRESSURE_DROP_THRESHOLD = 4.0;
const DEWPOINT_SPREAD_THRESHOLD = 1.5;

function getTimeWeight(leadHours: number): number {
  if (leadHours <= 3) return 1.0;
  if (leadHours <= 6) return 0.8;
  if (leadHours <= 9) return 0.6;
  return 0.4;
}

export function analyzePrecipitation(hourlyForecasts: HourlyForecastPoint[]): RainPrediction {
  if (!hourlyForecasts.length) {
    return {
      risk_level: 'none',
      risk_score: 0,
      confidence: 0,
      intensity: 'none',
      message: 'Analyse non disponible',
      umbrella_needed: false,
      max_prob: 0,
      max_mm: 0,
    };
  }

  const forecasts = hourlyForecasts.slice(0, 12);
  const pressureValues = forecasts.map((f) => f.pressure).filter((p) => Number.isFinite(p));

  const scoredPeriods = forecasts.map((f, i) => {
    const leadTime = i + 1;
    const timeWeight = getTimeWeight(leadTime);
    let score = 0;

    score += Math.min(f.precipitationProb / 100, 1) * 35 * timeWeight;
    score += Math.min(f.precipitationMm / 10, 1) * 25 * timeWeight;

    if (RAINY_CODES.has(f.weatherCode)) {
      let codeBonus = 15;
      if (HEAVY_RAIN_CODES.has(f.weatherCode)) codeBonus = 20;
      else if (DRIZZLE_CODES.has(f.weatherCode)) codeBonus = 10;
      score += codeBonus * timeWeight;
    }

    if (f.humidity > 85) {
      score += Math.min(((f.humidity - 85) / 15) * 10 * timeWeight, 10);
    }

    if (pressureValues.length >= 2 && i > 0) {
      const pressureDrop = pressureValues[0] - pressureValues[Math.min(i, pressureValues.length - 1)];
      if (pressureDrop > PRESSURE_DROP_THRESHOLD) {
        score += Math.min((pressureDrop / 12) * 10, 10) * timeWeight;
      }
    }

    if (f.cloudCover > 85) {
      score += 5 * timeWeight;
    }

    const spread = f.temp - f.dewpoint;
    if (spread < DEWPOINT_SPREAD_THRESHOLD) {
      const dewScore = (1 - spread / DEWPOINT_SPREAD_THRESHOLD) * 10 * timeWeight;
      score += Math.max(0, Math.min(10, dewScore));
    }

    const active = f.precipitationProb > 40 || f.precipitationMm > 0.5 || score > 35;
    return { index: i, forecast: f, score, active };
  });

  const rainPeriods: Array<{ max_score: number; max_prob: number; max_mm: number }> = [];
  let current: { max_score: number; max_prob: number; max_mm: number } | null = null;

  for (const sp of scoredPeriods) {
    if (sp.active) {
      if (!current) {
        current = {
          max_score: sp.score,
          max_prob: sp.forecast.precipitationProb,
          max_mm: sp.forecast.precipitationMm,
        };
      } else {
        current.max_score = Math.max(current.max_score, sp.score);
        current.max_prob = Math.max(current.max_prob, sp.forecast.precipitationProb);
        current.max_mm = Math.max(current.max_mm, sp.forecast.precipitationMm);
      }
    } else if (current) {
      rainPeriods.push(current);
      current = null;
    }
  }
  if (current) rainPeriods.push(current);

  if (!rainPeriods.length) {
    const maxScorePeriod = scoredPeriods.reduce((best, cur) => (cur.score > best.score ? cur : best), scoredPeriods[0]);
    if (maxScorePeriod && maxScorePeriod.score > 20) {
      return {
        risk_level: 'very_low',
        risk_score: Math.round(maxScorePeriod.score),
        confidence: Math.min(50, Math.round(maxScorePeriod.score * 0.5)),
        intensity: 'light',
        message: 'Petit risque de pluie isolée dans les prochaines heures.',
        umbrella_needed: false,
        max_prob: 20,
        max_mm: 0.3,
      };
    }
    return {
      risk_level: 'none',
      risk_score: 0,
      confidence: 90,
      intensity: 'none',
      message: 'Ciel sec attendu sur les 12 prochaines heures.',
      umbrella_needed: false,
      max_prob: 0,
      max_mm: 0,
    };
  }

  const bestPeriod = rainPeriods.reduce((a, b) => (b.max_score > a.max_score ? b : a), rainPeriods[0]);
  const rawScore = Math.min(100, Math.round(bestPeriod.max_score));

  if (bestPeriod.max_mm > 3 || bestPeriod.max_prob > 85 || rawScore > 75) {
    return {
      risk_level: 'high',
      risk_score: rawScore,
      confidence: rawScore,
      intensity: 'heavy',
      message: 'Pluie probable. Prends un parapluie avant de sortir.',
      umbrella_needed: true,
      max_prob: bestPeriod.max_prob,
      max_mm: bestPeriod.max_mm,
    };
  }
  if (bestPeriod.max_mm > 1.5 || bestPeriod.max_prob > 65 || rawScore > 60) {
    return {
      risk_level: 'medium',
      risk_score: rawScore,
      confidence: rawScore,
      intensity: 'moderate',
      message: 'Risque de pluie notable. Un parapluie peut être utile.',
      umbrella_needed: true,
      max_prob: bestPeriod.max_prob,
      max_mm: bestPeriod.max_mm,
    };
  }
  if (bestPeriod.max_mm > 0.5 || bestPeriod.max_prob > 45 || rawScore > 40) {
    return {
      risk_level: 'low',
      risk_score: rawScore,
      confidence: rawScore,
      intensity: 'light',
      message: 'Faible risque d’averse. Surveille l’évolution du ciel.',
      umbrella_needed: false,
      max_prob: bestPeriod.max_prob,
      max_mm: bestPeriod.max_mm,
    };
  }

  return {
    risk_level: 'very_low',
    risk_score: rawScore,
    confidence: Math.max(30, rawScore),
    intensity: 'light',
    message: 'Risque très faible de pluie passagère.',
    umbrella_needed: false,
    max_prob: bestPeriod.max_prob,
    max_mm: bestPeriod.max_mm,
  };
}

export function getPeriodOfDay(hour: number, isDay: number): string {
  if (!isDay) return 'nuit';
  if (hour >= 5 && hour < 11) return 'matin';
  if (hour >= 11 && hour < 14) return 'midi';
  if (hour >= 14 && hour < 17) return 'apres_midi';
  if (hour >= 17 && hour < 20) return 'soir';
  return 'nuit';
}

export function getWeatherDescriptionAndBg(code: number, isDay: number, hour: number): {
  description: string;
  bg_class: 'clear-day' | 'clear-night' | 'clouds' | 'rain' | 'storm' | 'fog' | 'snow' | 'dawn-dusk';
} {
  const isDawnOrDusk = hour === 6 || hour === 18;
  const map: Record<number, { desc: string; bg: 'clear-day' | 'clear-night' | 'clouds' | 'rain' | 'storm' | 'fog' | 'snow' | 'dawn-dusk' }> = {
    0: { desc: 'Ciel dégagé', bg: isDawnOrDusk ? 'dawn-dusk' : isDay ? 'clear-day' : 'clear-night' },
    1: { desc: 'Plutôt dégagé', bg: isDawnOrDusk ? 'dawn-dusk' : isDay ? 'clear-day' : 'clear-night' },
    2: { desc: 'Quelques nuages', bg: isDay ? 'clouds' : 'clear-night' },
    3: { desc: 'Ciel couvert', bg: 'clouds' },
    45: { desc: 'Brouillard', bg: 'fog' },
    48: { desc: 'Brouillard givrant', bg: 'fog' },
    51: { desc: 'Bruine légère', bg: 'rain' },
    53: { desc: 'Bruine modérée', bg: 'rain' },
    55: { desc: 'Pluie fine', bg: 'rain' },
    61: { desc: 'Pluie légère', bg: 'rain' },
    63: { desc: 'Pluie modérée', bg: 'rain' },
    65: { desc: 'Forte pluie', bg: 'rain' },
    71: { desc: 'Neige légère', bg: 'snow' },
    73: { desc: 'Neige modérée', bg: 'snow' },
    75: { desc: 'Forte neige', bg: 'snow' },
    77: { desc: 'Grésil', bg: 'snow' },
    80: { desc: 'Averses passagères', bg: 'rain' },
    81: { desc: 'Averses soutenues', bg: 'rain' },
    82: { desc: 'Fortes averses', bg: 'rain' },
    85: { desc: 'Averses de neige', bg: 'snow' },
    86: { desc: 'Neige soutenue', bg: 'snow' },
    95: { desc: 'Orage', bg: 'storm' },
    96: { desc: 'Orage avec grêle', bg: 'storm' },
    99: { desc: 'Orage violent', bg: 'storm' },
  };
  const found = map[code];
  if (found) return { description: found.desc, bg_class: found.bg };
  return {
    description: 'Ciel variable',
    bg_class: isDay ? 'clouds' : 'clear-night',
  };
}

export function getClothingAdvice(
  temp: number,
  windKmh: number,
  precipMm: number,
  uvIndex: number,
  isDay: number,
  period: string,
  rainRisk: number
) {
  const layers: string[] = [];
  let text = '';

  if (temp > 30) {
    text = 'T-shirt respirant et tenue légère, la chaleur est marquée.';
    layers.push('T-shirt léger', 'Pantalon fluide ou short');
  } else if (temp > 22) {
    text = 'Chemise légère ou t-shirt, la température est agréable.';
    layers.push('Haut léger', 'Pantalon en coton');
  } else if (temp > 15) {
    text = 'Pull léger ou surchemise conseillé, l’air reste frais.';
    layers.push('T-shirt', 'Pull fin');
  } else if (temp > 8) {
    text = 'Pull chaud et veste coupe-vent, il fait frais.';
    layers.push('Pull chaud', 'Veste');
  } else {
    text = 'Manteau chaud recommandé, couvre bien les extrémités.';
    layers.push('Manteau', 'Écharpe');
  }

  if (windKmh > 30) {
    text += ' Un coupe-vent sera utile face aux rafales.';
    layers.push('Coupe-vent');
  }

  if (precipMm > 0.5 || rainRisk > 50) {
    text = 'Prends un parapluie ou un imperméable. ' + text;
    layers.push('Parapluie');
  } else if (rainRisk > 30) {
    text = 'Garde un parapluie compact sous la main. ' + text;
    layers.push('Parapluie (option)');
  }

  if (uvIndex > 5 && isDay && temp > 20) {
    text += ' Protège-toi avec lunettes et crème solaire.';
    layers.push('Protection solaire');
  }

  if (period === 'nuit' && temp < 16) {
    text += ' Prévois une couche supplémentaire pour la soirée.';
  }

  return { text, layers };
}

export function getActivityRecommendations(
  temp: number,
  windKmh: number,
  precipMm: number,
  cloudCover: number,
  period: string,
  rainRisk: number
) {
  const make = (name: string, key: string, score: number, reason: string) => {
    const clamped = Math.max(0, Math.min(10, score));
    const status = clamped > 7 ? 'recommandee' : clamped >= 4 ? 'possible' : 'deconseille';
    return { name, key, score: clamped, status, reason };
  };

  if (period === 'nuit') {
    return [
      make('Sortie soirée', 'evening', precipMm > 0.5 || rainRisk > 55 ? 4 : 8, precipMm > 0.5 ? 'Pluie nocturne probable' : 'Soirée calme et respirable'),
      make('Trajet Moto', 'moto', windKmh > 30 || precipMm > 0.4 ? 4 : 7, 'Allume tes feux et reste attentif à la visibilité'),
    ];
  }

  const activities = [];

  let picnicScore = 8;
  let picnicReason = 'Conditions douces pour déjeuner dehors';
  if (precipMm > 0.5 || rainRisk > 50) {
    picnicScore -= 5;
    picnicReason = 'Risque de pluie, privilégie un espace couvert';
  } else if (windKmh > 25) {
    picnicScore -= 2;
    picnicReason = 'Vent modéré à fort';
  } else if (temp < 15) {
    picnicScore -= 2;
    picnicReason = 'Un peu frais à l’ombre';
  }
  activities.push(make('Déjeuner dehors', 'picnic', picnicScore, picnicReason));

  let walkScore = 8;
  let walkReason = 'Idéal pour marcher';
  if (precipMm > 1 || rainRisk > 60) {
    walkScore -= 4;
    walkReason = 'Averses probables, reste au sec';
  } else if (precipMm > 0.3 || rainRisk > 35) {
    walkScore -= 2;
    walkReason = 'Prends un parapluie par précaution';
  }
  if (windKmh > 35) {
    walkScore -= 2;
    walkReason = 'Rafales soutenues';
  }
  activities.push(make('Marche & Sport', 'walk', walkScore, walkReason));

  let bikeScore = 8;
  let bikeReason = 'Route sèche et visibilité correcte';
  if (windKmh > 35) {
    bikeScore -= 4;
    bikeReason = 'Rafales dangereuses pour deux-roues';
  }
  if (precipMm > 0.5 || rainRisk > 50) {
    bikeScore -= 3;
    bikeReason = 'Chaussée glissante attendue';
  }
  activities.push(make('Vélo / Moto', 'moto', bikeScore, bikeReason));

  if (period === 'matin' || period === 'apres_midi') {
    let gardenScore = 7;
    let gardenReason = 'Moment favorable pour le plein air';
    if (precipMm > 2 || rainRisk > 70) {
      gardenScore -= 3;
      gardenReason = 'Sol détrempé par la pluie';
    } else if (temp > 33) {
      gardenScore -= 2;
      gardenReason = 'Chaleur intense aux heures de pointe';
    }
    activities.push(make('Jardin & Plein air', 'garden', gardenScore, gardenReason));
  }

  let laundryScore = 7;
  let laundryReason = 'Séchage naturel efficace';
  if (precipMm > 0.2 || rainRisk > 30) {
    laundryScore -= 4;
    laundryReason = 'Risque d’averse, sèche à l’abri';
  } else if (cloudCover > 80) {
    laundryScore -= 1;
    laundryReason = 'Ciel couvert, séchage plus lent';
  }
  activities.push(make('Lessive & Séchage', 'laundry', laundryScore, laundryReason));

  return activities.sort((a, b) => b.score - a.score);
}

export function getContextualAdvice(
  temp: number,
  windKmh: number,
  precipMm: number,
  uvIndex: number,
  isDay: number,
  hour: number,
  rainRisk: number
) {
  const period = getPeriodOfDay(hour, isDay);
  let weather = 'normal';
  if (precipMm > 1 || rainRisk > 70) weather = 'pluie';
  else if (precipMm > 0.3 || rainRisk > 40) weather = 'risque_pluie';
  else if (windKmh > 40) weather = 'vent';
  else if (temp > 32) weather = 'chaud';
  else if (temp < 8) weather = 'froid';

  const advices: Record<'student' | 'merchant' | 'household' | 'rider', string> = {
    student: '',
    merchant: '',
    household: '',
    rider: '',
  };

  if (period === 'matin') {
    advices.student =
      weather === 'pluie'
        ? "Prends ton parapluie et protège tes cahiers pour le trajet vers l'école."
        : weather === 'risque_pluie'
          ? "Glisse un parapluie dans ton sac, une averse reste possible."
          : weather === 'froid'
            ? 'Mets une veste chaude ce matin avant de partir en cours.'
            : weather === 'chaud'
              ? "Il fera chaud dès la fin de matinée, emporte une gourde d'eau."
              : "Ciel favorable pour ta journée de cours.";
  } else if (period === 'midi') {
    advices.student = 'Hydrate-toi bien pendant la pause de midi et privilégie l’ombre si le soleil tape.';
  } else if (period === 'apres_midi') {
    advices.student = weather === 'pluie' ? 'Rentre directement ou attends la fin de l’averse.' : 'Bon après-midi de cours et de révisions.';
  } else if (period === 'soir') {
    advices.student = 'La fraîcheur s’installe, moment idéal pour travailler au calme.';
  } else {
    advices.student = 'Nuit calme — prépare tes affaires pour demain matin.';
  }

  if (period === 'matin') {
    advices.merchant =
      weather === 'pluie'
        ? 'Installe tes marchandises à l’abri sous bâche avant l’ouverture.'
        : weather === 'vent'
          ? 'Leste et attache solidement ton auvent face aux rafales.'
          : weather === 'chaud'
            ? 'Prévois de l’ombre et de l’eau fraîche pour ton étal.'
            : 'Conditions fluides pour accueillir les premiers clients.';
  } else if (period === 'midi' || period === 'apres_midi') {
    advices.merchant =
      weather === 'pluie' ? 'Protège les articles sensibles à l’humidité.' : 'Bonne visibilité commerciale cet après-midi.';
  } else if (period === 'soir') {
    advices.merchant = 'Anticipe la fermeture avant les éventuelles brumes ou pluies nocturnes.';
  } else {
    advices.merchant = 'Activité nocturne : veille à sécuriser les installations extérieures.';
  }

  if (period === 'matin') {
    advices.household =
      weather === 'pluie'
        ? 'Fais sécher le linge à l’intérieur et aère brièvement entre deux averses.'
        : weather === 'normal'
          ? 'Tu peux lancer une lessive et étendre dehors dès ce matin.'
          : 'Profite du matin pour aérer les pièces principales.';
  } else if (period === 'midi' || period === 'apres_midi') {
    advices.household =
      weather === 'chaud'
        ? 'Ferme volets et rideaux côté soleil pour préserver la fraîcheur.'
        : 'Rentre le linge avant la tombée du jour pour éviter l’humidité du soir.';
  } else {
    advices.household = 'Soirée paisible — vérifie les ouvertures si le vent se lève.';
  }

  if (period === 'matin' || period === 'midi' || period === 'apres_midi') {
    advices.rider =
      weather === 'pluie'
        ? 'Chaussée humide : réduis ta vitesse et augmente tes distances de freinage.'
        : weather === 'vent'
          ? 'Rafales latérales possibles, tiens fermement le guidon.'
          : weather === 'froid'
            ? 'Coupe-vent et gants recommandés contre l’air vif.'
            : weather === 'chaud'
              ? 'Hydrate-toi régulièrement et porte un casque ventilé.'
              : 'Visibilité claire et bonne adhérence sur la route.';
  } else {
    advices.rider = 'Visibilité réduite la nuit : vérifie tes phares et ralentis sur les axes humides.';
  }

  if (uvIndex > 6 && isDay && ['matin', 'midi', 'apres_midi'].includes(period)) {
    const uvNote = ' Indice UV élevé : protège ta peau.';
    advices.student += uvNote;
    advices.merchant += uvNote;
    advices.household += uvNote;
    advices.rider += uvNote;
  }

  return advices;
}

export function generateHealthAlerts(temp: number, wind: number, uv: number, weatherCode: number, precip: number): string[] {
  const alerts: string[] = [];
  if (temp > 35) alerts.push('Forte chaleur : hydrate-toi très régulièrement et évite les efforts prolongés au soleil.');
  if (temp < 2) alerts.push('Température très fraîche : couvre-toi chaudement.');
  if (uv > 8) alerts.push('Rayonnement UV très fort : crème solaire et chapeau indispensables.');
  if (wind > 50) alerts.push('Rafales puissantes : prudence près des arbres et structures légères.');
  if ([95, 96, 99].includes(weatherCode)) alerts.push('Orage actif : privilégie un abri sûr et débranche les appareils sensibles.');
  if (precip > 3) alerts.push('Pluie intense en cours : risques de ruissellement sur les routes.');
  return alerts;
}

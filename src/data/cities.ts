export interface AfricanCity {
  name: string;
  country: string;
  region: 'Afrique Centrale' | 'Afrique de l\'Est' | 'Afrique de l\'Ouest' | 'Afrique du Nord' | 'Afrique Australe';
  lat: number;
  lon: number;
  elevation: number;
  climateNote: string;
}

export const AFRICAN_CITIES: AfricanCity[] = [
  { name: 'Goma', country: 'RD Congo', region: 'Afrique Centrale', lat: -1.6585, lon: 29.2203, elevation: 1490, climateNote: 'Climat équatorial tempéré d’altitude au bord du lac Kivu' },
  { name: 'Kinshasa', country: 'RD Congo', region: 'Afrique Centrale', lat: -4.3276, lon: 15.3136, elevation: 240, climateNote: 'Chaud et humide le long du fleuve Congo' },
  { name: 'Bukavu', country: 'RD Congo', region: 'Afrique Centrale', lat: -2.5083, lon: 28.8608, elevation: 1498, climateNote: 'Brises lacustres fraîches et pluies de montagne' },
  { name: 'Lubumbashi', country: 'RD Congo', region: 'Afrique Centrale', lat: -11.6876, lon: 27.5026, elevation: 1208, climateNote: 'Alternance marquée entre saison sèche et pluies australes' },
  { name: 'Kigali', country: 'Rwanda', region: 'Afrique de l\'Est', lat: -1.9441, lon: 30.0619, elevation: 1567, climateNote: 'Collines tempérées aux matinées claires et averses courtes' },
  { name: 'Bujumbura', country: 'Burundi', region: 'Afrique de l\'Est', lat: -3.3822, lon: 29.3644, elevation: 774, climateNote: 'Douceur tropicale sur les rives du lac Tanganyika' },
  { name: 'Nairobi', country: 'Kenya', region: 'Afrique de l\'Est', lat: -1.2921, lon: 36.8219, elevation: 1795, climateNote: 'Air vif d’altitude avec soirées fraîches et ciel lumineux' },
  { name: 'Mombasa', country: 'Kenya', region: 'Afrique de l\'Est', lat: -4.0435, lon: 39.6682, elevation: 17, climateNote: 'Alizés de l’océan Indien et chaleur côtière constante' },
  { name: 'Kampala', country: 'Ouganda', region: 'Afrique de l\'Est', lat: 0.3476, lon: 32.5825, elevation: 1190, climateNote: 'Orages tropicaux ponctuels modulés par le lac Victoria' },
  { name: 'Dar es Salaam', country: 'Tanzanie', region: 'Afrique de l\'Est', lat: -6.7924, lon: 39.2083, elevation: 16, climateNote: 'Brise marine chaude et moussons côtières' },
  { name: 'Addis-Abeba', country: 'Éthiopie', region: 'Afrique de l\'Est', lat: 9.0320, lon: 38.7469, elevation: 2355, climateNote: 'Hauts plateaux frais avec grand ensoleillement diurne' },
  { name: 'Djibouti', country: 'Djibouti', region: 'Afrique de l\'Est', lat: 11.5721, lon: 43.1456, elevation: 14, climateNote: 'Aride maritime sur le golfe d’Aden' },
  { name: 'Mogadiscio', country: 'Somalie', region: 'Afrique de l\'Est', lat: 2.0469, lon: 45.3182, elevation: 9, climateNote: 'Vents de mousson chauds sur la côte de l’océan Indien' },
  { name: 'Lagos', country: 'Nigeria', region: 'Afrique de l\'Ouest', lat: 6.5244, lon: 3.3792, elevation: 11, climateNote: 'Lagune atlantique humide aux grains intenses en saison des pluies' },
  { name: 'Abuja', country: 'Nigeria', region: 'Afrique de l\'Ouest', lat: 9.0765, lon: 7.3986, elevation: 476, climateNote: 'Savane centrale avec harmattan sec en hiver' },
  { name: 'Dakar', country: 'Sénégal', region: 'Afrique de l\'Ouest', lat: 14.7167, lon: -17.4677, elevation: 22, climateNote: 'Alizés océaniques frais sur la presqu’île du Cap-Vert' },
  { name: 'Abidjan', country: 'Côte d\'Ivoire', region: 'Afrique de l\'Ouest', lat: 5.3600, lon: -4.0083, elevation: 18, climateNote: 'Climat subéquatorial lagunaire et brises du golfe de Guinée' },
  { name: 'Accra', country: 'Ghana', region: 'Afrique de l\'Ouest', lat: 5.6037, lon: -0.1870, elevation: 61, climateNote: 'Côte sèche modérée par les vents atlantiques' },
  { name: 'Bamako', country: 'Mali', region: 'Afrique de l\'Ouest', lat: 12.6392, lon: -8.0029, elevation: 350, climateNote: 'Soudano-sahélien ensoleillé le long du fleuve Niger' },
  { name: 'Ouagadougou', country: 'Burkina Faso', region: 'Afrique de l\'Ouest', lat: 12.3714, lon: -1.5197, elevation: 305, climateNote: 'Chaleur sèche sahélienne et hivernage estival' },
  { name: 'Niamey', country: 'Niger', region: 'Afrique de l\'Ouest', lat: 13.5116, lon: 2.1254, elevation: 207, climateNote: 'Ciel dégagé et vents secs du Sahel' },
  { name: 'Conakry', country: 'Guinée', region: 'Afrique de l\'Ouest', lat: 9.6412, lon: -13.5784, elevation: 13, climateNote: 'Mousson atlantique généreuse et douceur côtière' },
  { name: 'Lomé', country: 'Togo', region: 'Afrique de l\'Ouest', lat: 6.1375, lon: 1.2123, elevation: 10, climateNote: 'Microclimat côtier sec et ventilé' },
  { name: 'Cotonou', country: 'Bénin', region: 'Afrique de l\'Ouest', lat: 6.3703, lon: 2.3912, elevation: 6, climateNote: 'Douceur maritime entre lagune et océan' },
  { name: 'Nouakchott', country: 'Mauritanie', region: 'Afrique de l\'Ouest', lat: 18.0735, lon: -15.9582, elevation: 7, climateNote: 'Désert côtier adouci par les brises de l’Atlantique' },
  { name: 'Douala', country: 'Cameroun', region: 'Afrique Centrale', lat: 4.0511, lon: 9.7679, elevation: 13, climateNote: 'Estuaire équatorial très arrosé sous l’influence du mont Cameroun' },
  { name: 'Yaoundé', country: 'Cameroun', region: 'Afrique Centrale', lat: 3.8480, lon: 11.5021, elevation: 726, climateNote: 'Collines verdoyantes et température modérée par l’altitude' },
  { name: 'Libreville', country: 'Gabon', region: 'Afrique Centrale', lat: 0.4162, lon: 9.4673, elevation: 12, climateNote: 'Climat équatorial maritime constant' },
  { name: 'Brazzaville', country: 'Congo', region: 'Afrique Centrale', lat: -4.2634, lon: 15.2429, elevation: 320, climateNote: 'Saisons contrastées sur la rive nord du Pool Malebo' },
  { name: 'Pointe-Noire', country: 'Congo', region: 'Afrique Centrale', lat: -4.7761, lon: 11.8635, elevation: 17, climateNote: 'Courant froid de Benguela et brume côtière' },
  { name: 'Bangui', country: 'Centrafrique', region: 'Afrique Centrale', lat: 4.3947, lon: 18.5582, elevation: 369, climateNote: 'Savane boisée au bord de l’Oubangui' },
  { name: 'N\'Djamena', country: 'Tchad', region: 'Afrique Centrale', lat: 12.1348, lon: 15.0557, elevation: 298, climateNote: 'Grande amplitude thermique sahélienne' },
  { name: 'Luanda', country: 'Angola', region: 'Afrique Australe', lat: -8.8390, lon: 13.2894, elevation: 6, climateNote: 'Côte semi-aride rafraîchie par l’Atlantique Sud' },
  { name: 'Johannesburg', country: 'Afrique du Sud', region: 'Afrique Australe', lat: -26.2041, lon: 28.0473, elevation: 1753, climateNote: 'Highveld ensoleillé aux orages d’été spectaculaires' },
  { name: 'Le Cap', country: 'Afrique du Sud', region: 'Afrique Australe', lat: -33.9249, lon: 18.4241, elevation: 25, climateNote: 'Climat méditerranéen sculpté par les vents des deux océans' },
  { name: 'Durban', country: 'Afrique du Sud', region: 'Afrique Australe', lat: -29.8587, lon: 31.0218, elevation: 8, climateNote: 'Subtropical humide baigné par le courant des Aiguilles' },
  { name: 'Windhoek', country: 'Namibie', region: 'Afrique Australe', lat: -22.5609, lon: 17.0658, elevation: 1655, climateNote: 'Ciel pur semi-aride sur les hauts plateaux' },
  { name: 'Gaborone', country: 'Botswana', region: 'Afrique Australe', lat: -24.6282, lon: 25.9231, elevation: 1014, climateNote: 'Hiver sec cristallin et étés chauds du Kalahari' },
  { name: 'Lusaka', country: 'Zambie', region: 'Afrique Australe', lat: -15.3875, lon: 28.3228, elevation: 1277, climateNote: 'Plateau zambien tempéré et lumineux' },
  { name: 'Harare', country: 'Zimbabwe', region: 'Afrique Australe', lat: -17.8252, lon: 31.0335, elevation: 1490, climateNote: 'Printemps perpétuel d’altitude et nuits fraîches' },
  { name: 'Maputo', country: 'Mozambique', region: 'Afrique Australe', lat: -25.9692, lon: 32.5732, elevation: 47, climateNote: 'Douceur subtropicale sur l’océan Indien' },
  { name: 'Antananarivo', country: 'Madagascar', region: 'Afrique Australe', lat: -18.8792, lon: 47.5079, elevation: 1276, climateNote: 'Hauts plateaux malgaches frais avec brumes matinales' },
  { name: 'Le Caire', country: 'Égypte', region: 'Afrique du Nord', lat: 30.0444, lon: 31.2357, elevation: 23, climateNote: 'Désertique lumineux adouci par le delta du Nil' },
  { name: 'Alexandrie', country: 'Égypte', region: 'Afrique du Nord', lat: 31.2001, lon: 29.9187, elevation: 5, climateNote: 'Brises méditerranéennes et hivers doux' },
  { name: 'Louxor', country: 'Égypte', region: 'Afrique du Nord', lat: 25.6872, lon: 32.6396, elevation: 76, climateNote: 'Ensoleillement quasi permanent en Haute-Égypte' },
  { name: 'Casablanca', country: 'Maroc', region: 'Afrique du Nord', lat: 33.5731, lon: -7.5898, elevation: 27, climateNote: 'Climat océanique tempéré par les embruns atlantiques' },
  { name: 'Marrakech', country: 'Maroc', region: 'Afrique du Nord', lat: 31.6295, lon: -7.9811, elevation: 466, climateNote: 'Lumière sèche au pied du Haut Atlas' },
  { name: 'Tanger', country: 'Maroc', region: 'Afrique du Nord', lat: 35.7595, lon: -5.8340, elevation: 15, climateNote: 'Carrefour venteux entre Atlantique et Méditerranée' },
  { name: 'Tunis', country: 'Tunisie', region: 'Afrique du Nord', lat: 36.8065, lon: 10.1815, elevation: 4, climateNote: 'Méditerranéen lumineux aux étés chauds' },
  { name: 'Alger', country: 'Algérie', region: 'Afrique du Nord', lat: 36.7538, lon: 3.0588, elevation: 50, climateNote: 'Douceur méditerranéenne et pluies hivernales côtières' },
];

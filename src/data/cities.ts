import { CityOption } from '../types/app';

export const CITIES: CityOption[] = [
  // Egypt (Method 5 = Egyptian General Authority of Survey)
  { id: 'eg-cairo', governorate: 'القاهرة', city: 'القاهرة', country: 'مصر', countryEn: 'Egypt', cityEn: 'Cairo', lat: 30.0444, lng: 31.2357, tzOffset: 2, method: 5 },
  { id: 'eg-giza', governorate: 'الجيزة', city: 'الجيزة', country: 'مصر', countryEn: 'Egypt', cityEn: 'Giza', lat: 30.0131, lng: 31.2089, tzOffset: 2, method: 5 },
  { id: 'eg-alex', governorate: 'الإسكندرية', city: 'الإسكندرية', country: 'مصر', countryEn: 'Egypt', cityEn: 'Alexandria', lat: 31.2001, lng: 29.9187, tzOffset: 2, method: 5 },
  { id: 'eg-dakahlia', governorate: 'الدقهلية', city: 'المنصورة', country: 'مصر', countryEn: 'Egypt', cityEn: 'Mansoura', lat: 31.0409, lng: 31.3785, tzOffset: 2, method: 5 },
  { id: 'eg-gharbia', governorate: 'الغربية', city: 'طنطا', country: 'مصر', countryEn: 'Egypt', cityEn: 'Tanta', lat: 30.7865, lng: 31.0004, tzOffset: 2, method: 5 },
  { id: 'eg-sharqia', governorate: 'الشرقية', city: 'الزقازيق', country: 'مصر', countryEn: 'Egypt', cityEn: 'Zagazig', lat: 30.5877, lng: 31.5020, tzOffset: 2, method: 5 },
  { id: 'eg-menoufia', governorate: 'المنوفية', city: 'شبين الكوم', country: 'مصر', countryEn: 'Egypt', cityEn: 'Shibin El Kom', lat: 30.5503, lng: 31.0106, tzOffset: 2, method: 5 },
  { id: 'eg-qalyubia', governorate: 'القليوبية', city: 'بنها', country: 'مصر', countryEn: 'Egypt', cityEn: 'Banha', lat: 30.4591, lng: 31.1786, tzOffset: 2, method: 5 },
  { id: 'eg-beheira', governorate: 'البحيرة', city: 'دمنهور', country: 'مصر', countryEn: 'Egypt', cityEn: 'Damanhour', lat: 31.0341, lng: 30.4682, tzOffset: 2, method: 5 },
  { id: 'eg-kafr', governorate: 'كفر الشيخ', city: 'كفر الشيخ', country: 'مصر', countryEn: 'Egypt', cityEn: 'Kafr El Sheikh', lat: 31.1107, lng: 30.9388, tzOffset: 2, method: 5 },
  { id: 'eg-damietta', governorate: 'دمياط', city: 'دمياط', country: 'مصر', countryEn: 'Egypt', cityEn: 'Damietta', lat: 31.4175, lng: 31.8144, tzOffset: 2, method: 5 },
  { id: 'eg-portsaid', governorate: 'بورسعيد', city: 'بورسعيد', country: 'مصر', countryEn: 'Egypt', cityEn: 'Port Said', lat: 31.2653, lng: 32.3019, tzOffset: 2, method: 5 },
  { id: 'eg-ismailia', governorate: 'الإسماعيلية', city: 'الإسماعيلية', country: 'مصر', countryEn: 'Egypt', cityEn: 'Ismailia', lat: 30.5965, lng: 32.2715, tzOffset: 2, method: 5 },
  { id: 'eg-suez', governorate: 'السويس', city: 'السويس', country: 'مصر', countryEn: 'Egypt', cityEn: 'Suez', lat: 29.9668, lng: 32.5498, tzOffset: 2, method: 5 },
  { id: 'eg-fayoum', governorate: 'الفيوم', city: 'الفيوم', country: 'مصر', countryEn: 'Egypt', cityEn: 'Faiyum', lat: 29.3084, lng: 30.8428, tzOffset: 2, method: 5 },
  { id: 'eg-benisuef', governorate: 'بني سويف', city: 'بني سويف', country: 'مصر', countryEn: 'Egypt', cityEn: 'Beni Suef', lat: 29.0661, lng: 31.0994, tzOffset: 2, method: 5 },
  { id: 'eg-minya', governorate: 'المنيا', city: 'المنيا', country: 'مصر', countryEn: 'Egypt', cityEn: 'Minya', lat: 28.0871, lng: 30.7618, tzOffset: 2, method: 5 },
  { id: 'eg-asyut', governorate: 'أسيوط', city: 'أسيوط', country: 'مصر', countryEn: 'Egypt', cityEn: 'Asyut', lat: 27.1783, lng: 31.1859, tzOffset: 2, method: 5 },
  { id: 'eg-sohag', governorate: 'سوهاج', city: 'سوهاج', country: 'مصر', countryEn: 'Egypt', cityEn: 'Sohag', lat: 26.5569, lng: 31.6948, tzOffset: 2, method: 5 },
  { id: 'eg-qena', governorate: 'قنا', city: 'قنا', country: 'مصر', countryEn: 'Egypt', cityEn: 'Qena', lat: 26.1551, lng: 32.7160, tzOffset: 2, method: 5 },
  { id: 'eg-luxor', governorate: 'الأقصر', city: 'الأقصر', country: 'مصر', countryEn: 'Egypt', cityEn: 'Luxor', lat: 25.6872, lng: 32.6396, tzOffset: 2, method: 5 },
  { id: 'eg-aswan', governorate: 'أسوان', city: 'أسوان', country: 'مصر', countryEn: 'Egypt', cityEn: 'Aswan', lat: 24.0889, lng: 32.8998, tzOffset: 2, method: 5 },
  { id: 'eg-redsea', governorate: 'البحر الأحمر', city: 'الغردقة', country: 'مصر', countryEn: 'Egypt', cityEn: 'Hurghada', lat: 27.2579, lng: 33.8116, tzOffset: 2, method: 5 },
  { id: 'eg-matrouh', governorate: 'مطروح', city: 'مرسى مطروح', country: 'مصر', countryEn: 'Egypt', cityEn: 'Marsa Matruh', lat: 31.3543, lng: 27.2373, tzOffset: 2, method: 5 },
  { id: 'eg-sinai-s', governorate: 'جنوب سيناء', city: 'شرم الشيخ', country: 'مصر', countryEn: 'Egypt', cityEn: 'Sharm El Sheikh', lat: 27.9158, lng: 34.3300, tzOffset: 2, method: 5 },
  { id: 'eg-sinai-n', governorate: 'شمال سيناء', city: 'العريش', country: 'مصر', countryEn: 'Egypt', cityEn: 'Arish', lat: 31.1321, lng: 33.8033, tzOffset: 2, method: 5 },
  { id: 'eg-newvalley', governorate: 'الوادي الجديد', city: 'الخارجة', country: 'مصر', countryEn: 'Egypt', cityEn: 'Kharga', lat: 25.4390, lng: 30.5500, tzOffset: 2, method: 5 },
  // Arab Cities
  { id: 'sa-makkah', governorate: 'مكة المكرمة', city: 'مكة المكرمة', country: 'السعودية', countryEn: 'Saudi Arabia', cityEn: 'Makkah', lat: 21.3891, lng: 39.8579, tzOffset: 3, method: 4 },
  { id: 'sa-madinah', governorate: 'المدينة المنورة', city: 'المدينة المنورة', country: 'السعودية', countryEn: 'Saudi Arabia', cityEn: 'Madinah', lat: 24.5247, lng: 39.5692, tzOffset: 3, method: 4 },
  { id: 'sa-riyadh', governorate: 'الرياض', city: 'الرياض', country: 'السعودية', countryEn: 'Saudi Arabia', cityEn: 'Riyadh', lat: 24.7136, lng: 46.6753, tzOffset: 3, method: 4 },
  { id: 'sa-jeddah', governorate: 'جدة', city: 'جدة', country: 'السعودية', countryEn: 'Saudi Arabia', cityEn: 'Jeddah', lat: 21.4858, lng: 39.1925, tzOffset: 3, method: 4 },
  { id: 'ps-quds', governorate: 'القدس', city: 'القدس الشريف', country: 'فلسطين', countryEn: 'Palestine', cityEn: 'Jerusalem', lat: 31.7683, lng: 35.2137, tzOffset: 2, method: 5 },
  { id: 'jo-amman', governorate: 'عمّان', city: 'عمّان', country: 'الأردن', countryEn: 'Jordan', cityEn: 'Amman', lat: 31.9454, lng: 35.9284, tzOffset: 3, method: 5 },
  { id: 'ae-dubai', governorate: 'دبي', city: 'دبي', country: 'الإمارات', countryEn: 'UAE', cityEn: 'Dubai', lat: 25.2048, lng: 55.2708, tzOffset: 4, method: 16 },
  { id: 'kw-city', governorate: 'الكويت', city: 'مدينة الكويت', country: 'الكويت', countryEn: 'Kuwait', cityEn: 'Kuwait City', lat: 29.3759, lng: 47.9774, tzOffset: 3, method: 9 },
  { id: 'ma-rabat', governorate: 'الرباط', city: 'الرباط', country: 'المغرب', countryEn: 'Morocco', cityEn: 'Rabat', lat: 34.0209, lng: -6.8416, tzOffset: 1, method: 21 },
];

export function getCityById(id: string): CityOption {
  return CITIES.find((c) => c.id === id) || CITIES[0];
}

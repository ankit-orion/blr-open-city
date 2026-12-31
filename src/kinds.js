// What a place is, in words, from its map tag ('amenity=cafe' -> 'Café'). Used by the map and its search.

const KIND = {
  'amenity=restaurant': 'Restaurant', 'amenity=fast_food': 'Fast food', 'amenity=cafe': 'Café', 'amenity=food_court': 'Food court', 'amenity=ice_cream': 'Ice cream', 'amenity=pub': 'Pub', 'amenity=bar': 'Bar',
  'amenity=bank': 'Bank', 'amenity=atm': 'ATM', 'amenity=pharmacy': 'Pharmacy', 'amenity=hospital': 'Hospital', 'amenity=clinic': 'Clinic', 'amenity=dentist': 'Dentist', 'amenity=doctors': 'Doctor',
  'amenity=school': 'School', 'amenity=college': 'College', 'amenity=university': 'University', 'amenity=kindergarten': 'Preschool', 'amenity=library': 'Library', 'amenity=place_of_worship': 'Place of worship',
  'amenity=fuel': 'Petrol pump', 'amenity=cinema': 'Cinema', 'amenity=theatre': 'Theatre', 'amenity=police': 'Police station', 'amenity=post_office': 'Post office', 'amenity=marketplace': 'Market', 'amenity=bus_station': 'Bus station',
  'amenity=community_centre': 'Community hall', 'amenity=courthouse': 'Court', 'amenity=fire_station': 'Fire station', 'amenity=townhall': 'Civic office', 'amenity=car_wash': 'Car wash', 'amenity=charging_station': 'Charging station',
  'shop=mall': 'Shopping mall', 'shop=supermarket': 'Supermarket', 'shop=department_store': 'Department store', 'shop=clothes': 'Clothes shop', 'shop=bakery': 'Bakery', 'shop=convenience': 'Convenience store', 'shop=electronics': 'Electronics shop',
  'shop=jewelry': 'Jewellery shop', 'shop=beauty': 'Beauty salon', 'shop=hairdresser': 'Hair salon', 'shop=furniture': 'Furniture shop', 'shop=car': 'Car showroom', 'shop=motorcycle': 'Two-wheeler showroom', 'shop=mobile_phone': 'Mobile phone shop',
  'shop=shoes': 'Shoe shop', 'shop=books': 'Bookshop', 'shop=optician': 'Optician', 'shop=greengrocer': 'Fruit and vegetable shop', 'shop=confectionery': 'Sweet shop', 'shop=pastry': 'Pastry shop', 'shop=dairy': 'Milk parlour', 'shop=car_repair': 'Car workshop',
  'shop=chemist': 'Chemist', 'shop=stationery': 'Stationery shop', 'shop=hardware': 'Hardware shop', 'shop=sports': 'Sports shop', 'shop=toys': 'Toy shop', 'shop=gift': 'Gift shop', 'shop=laundry': 'Laundry', 'shop=dry_cleaning': 'Dry cleaner', 'shop=tailor': 'Tailor', 'shop=alcohol': 'Wine shop',
  'tourism=hotel': 'Hotel', 'tourism=hostel': 'Hostel', 'tourism=guest_house': 'Guest house', 'tourism=museum': 'Museum', 'tourism=attraction': 'Attraction', 'tourism=gallery': 'Gallery',
  'leisure=park': 'Park', 'leisure=fitness_centre': 'Gym', 'leisure=sports_centre': 'Sports centre', 'leisure=stadium': 'Stadium', 'leisure=playground': 'Playground', 'leisure=swimming_pool': 'Swimming pool', 'leisure=pitch': 'Sports ground', 'leisure=garden': 'Garden',
  'office=company': 'Office', 'office=government': 'Government office', 'office=coworking': 'Co-working space', 'office=it': 'IT office', 'office=educational_institution': 'Institute',
};
const words = (s) => String(s).replace(/[_;]+/g, ' ').replace(/\s+/g, ' ').trim();
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
export function kindLabel(kind) {
  if (!kind) return ''; if (KIND[kind]) return KIND[kind]; const i = kind.indexOf('='); if (i < 0) return cap(words(kind)); const k = kind.slice(0, i), v = words(kind.slice(i + 1)); if (!v || v === 'yes') return cap(k === 'amenity' ? 'place' : k);
  return k === 'shop' ? cap(v) + ' shop' : k === 'office' ? cap(v) + ' office' : cap(v);
}

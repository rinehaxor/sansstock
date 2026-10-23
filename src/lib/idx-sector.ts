// TradingView's scanner returns FactSet sectors, which do not match the IDX-IC classification
// used by Bursa Efek Indonesia -- e.g. property developers (BSDE, PWON) come back as "Finance".
// This maps TradingView's (more specific) industry to the IDX-IC sector, falling back to the
// TradingView sector only where that sector maps unambiguously.

export const IDX_SECTORS = [
   'Energi',
   'Barang Baku',
   'Perindustrian',
   'Barang Konsumen Primer',
   'Barang Konsumen Non-Primer',
   'Kesehatan',
   'Keuangan',
   'Properti & Real Estat',
   'Teknologi',
   'Infrastruktur',
   'Transportasi & Logistik',
   'Produk Investasi Tercatat',
] as const;

export type IdxSector = (typeof IDX_SECTORS)[number];

const INDUSTRY_TO_IDX: Record<string, IdxSector> = {
   // Properti & Real Estat
   'Real Estate Development': 'Properti & Real Estat',
   'Real Estate Investment Trusts': 'Properti & Real Estat',
   Homebuilding: 'Properti & Real Estat',

   // Keuangan
   'Major Banks': 'Keuangan',
   'Regional Banks': 'Keuangan',
   'Savings Banks': 'Keuangan',
   'Finance/Rental/Leasing': 'Keuangan',
   'Investment Banks/Brokers': 'Keuangan',
   'Investment Managers': 'Keuangan',
   'Financial Conglomerates': 'Keuangan',
   'Life/Health Insurance': 'Keuangan',
   'Property/Casualty Insurance': 'Keuangan',
   'Multi-Line Insurance': 'Keuangan',
   'Specialty Insurance': 'Keuangan',
   'Insurance Brokers/Services': 'Keuangan',
   'Investment Trusts/Mutual Funds': 'Produk Investasi Tercatat',

   // Energi
   Coal: 'Energi',
   'Oil & Gas Production': 'Energi',
   'Integrated Oil': 'Energi',
   'Oil Refining/Marketing': 'Energi',
   'Oil & Gas Pipelines': 'Energi',
   'Contract Drilling': 'Energi',
   'Oilfield Services/Equipment': 'Energi',
   'Alternative Power Generation': 'Energi',

   // Barang Baku
   'Precious Metals': 'Barang Baku',
   'Other Metals/Minerals': 'Barang Baku',
   Steel: 'Barang Baku',
   Aluminum: 'Barang Baku',
   'Chemicals: Major Diversified': 'Barang Baku',
   'Chemicals: Specialty': 'Barang Baku',
   'Chemicals: Agricultural': 'Barang Baku',
   'Construction Materials': 'Barang Baku',
   'Containers/Packaging': 'Barang Baku',
   'Pulp & Paper': 'Barang Baku',
   'Forest Products': 'Barang Baku',

   // Perindustrian
   'Industrial Machinery': 'Perindustrian',
   'Trucks/Construction/Farm Machinery': 'Perindustrian',
   'Electrical Products': 'Perindustrian',
   'Industrial Conglomerates': 'Perindustrian',
   'Building Products': 'Perindustrian',
   'Tools & Hardware': 'Perindustrian',
   'Miscellaneous Manufacturing': 'Perindustrian',
   'Metal Fabrication': 'Perindustrian',
   'Aerospace & Defense': 'Perindustrian',
   'Wholesale Distributors': 'Perindustrian',
   'Miscellaneous Commercial Services': 'Perindustrian',
   'Personnel Services': 'Perindustrian',
   'Environmental Services': 'Perindustrian',
   'Engineering & Construction': 'Infrastruktur',

   // Barang Konsumen Primer
   'Food: Major Diversified': 'Barang Konsumen Primer',
   'Food: Meat/Fish/Dairy': 'Barang Konsumen Primer',
   'Food: Specialty/Candy': 'Barang Konsumen Primer',
   'Agricultural Commodities/Milling': 'Barang Konsumen Primer',
   'Beverages: Non-Alcoholic': 'Barang Konsumen Primer',
   'Beverages: Alcoholic': 'Barang Konsumen Primer',
   Tobacco: 'Barang Konsumen Primer',
   'Household/Personal Care': 'Barang Konsumen Primer',
   'Food Retail': 'Barang Konsumen Primer',
   'Food Distributors': 'Barang Konsumen Primer',
   'Drugstore Chains': 'Barang Konsumen Primer',

   // Barang Konsumen Non-Primer
   'Motor Vehicles': 'Barang Konsumen Non-Primer',
   'Auto Parts: OEM': 'Barang Konsumen Non-Primer',
   'Automotive Aftermarket': 'Barang Konsumen Non-Primer',
   'Department Stores': 'Barang Konsumen Non-Primer',
   'Specialty Stores': 'Barang Konsumen Non-Primer',
   'Apparel/Footwear Retail': 'Barang Konsumen Non-Primer',
   'Apparel/Footwear': 'Barang Konsumen Non-Primer',
   Textiles: 'Barang Konsumen Non-Primer',
   'Home Furnishings': 'Barang Konsumen Non-Primer',
   'Electronics/Appliances': 'Barang Konsumen Non-Primer',
   'Electronics/Appliance Stores': 'Barang Konsumen Non-Primer',
   'Recreational Products': 'Barang Konsumen Non-Primer',
   'Other Consumer Specialties': 'Barang Konsumen Non-Primer',
   'Other Consumer Services': 'Barang Konsumen Non-Primer',
   'Consumer Sundries': 'Barang Konsumen Non-Primer',
   Restaurants: 'Barang Konsumen Non-Primer',
   'Hotels/Resorts/Cruise lines': 'Barang Konsumen Non-Primer',
   'Casinos/Gaming': 'Barang Konsumen Non-Primer',
   'Movies/Entertainment': 'Barang Konsumen Non-Primer',
   Broadcasting: 'Barang Konsumen Non-Primer',
   'Cable/Satellite TV': 'Barang Konsumen Non-Primer',
   Publishing: 'Barang Konsumen Non-Primer',
   'Publishing: Newspapers': 'Barang Konsumen Non-Primer',
   'Publishing: Books/Magazines': 'Barang Konsumen Non-Primer',
   'Advertising/Marketing Services': 'Barang Konsumen Non-Primer',
   'Internet Retail': 'Barang Konsumen Non-Primer',
   'Catalog/Specialty Distribution': 'Barang Konsumen Non-Primer',

   // Kesehatan
   'Pharmaceuticals: Major': 'Kesehatan',
   'Pharmaceuticals: Other': 'Kesehatan',
   'Pharmaceuticals: Generic': 'Kesehatan',
   'Medical Specialties': 'Kesehatan',
   'Medical Distributors': 'Kesehatan',
   'Hospital/Nursing Management': 'Kesehatan',
   'Medical/Nursing Services': 'Kesehatan',
   'Services to the Health Industry': 'Kesehatan',
   Biotechnology: 'Kesehatan',

   // Teknologi
   'Internet Software/Services': 'Teknologi',
   'Packaged Software': 'Teknologi',
   'Information Technology Services': 'Teknologi',
   'Data Processing Services': 'Teknologi',
   'Computer Processing Hardware': 'Teknologi',
   'Computer Peripherals': 'Teknologi',
   'Computer Communications': 'Teknologi',
   'Electronic Components': 'Teknologi',
   'Electronic Equipment/Instruments': 'Teknologi',
   'Electronics Distributors': 'Teknologi',
   'Telecommunications Equipment': 'Teknologi',
   Semiconductors: 'Teknologi',

   // Infrastruktur
   'Major Telecommunications': 'Infrastruktur',
   'Specialty Telecommunications': 'Infrastruktur',
   'Wireless Telecommunications': 'Infrastruktur',
   'Electric Utilities': 'Infrastruktur',
   'Gas Distributors': 'Infrastruktur',
   'Water Utilities': 'Infrastruktur',

   // Transportasi & Logistik
   Airlines: 'Transportasi & Logistik',
   'Air Freight/Couriers': 'Transportasi & Logistik',
   'Marine Shipping': 'Transportasi & Logistik',
   Trucking: 'Transportasi & Logistik',
   Railroads: 'Transportasi & Logistik',
   'Other Transportation': 'Transportasi & Logistik',
};

// Only TradingView sectors that map to a single IDX-IC sector. "Finance", "Industrial Services",
// "Commercial Services", etc. are deliberately absent: they span several IDX-IC sectors.
const SECTOR_TO_IDX: Record<string, IdxSector> = {
   'Energy Minerals': 'Energi',
   'Non-Energy Minerals': 'Barang Baku',
   'Process Industries': 'Barang Baku',
   'Health Technology': 'Kesehatan',
   'Health Services': 'Kesehatan',
   'Technology Services': 'Teknologi',
   'Electronic Technology': 'Teknologi',
   Communications: 'Infrastruktur',
   Utilities: 'Infrastruktur',
   Transportation: 'Transportasi & Logistik',
   'Consumer Durables': 'Barang Konsumen Non-Primer',
   'Consumer Services': 'Barang Konsumen Non-Primer',
   'Food & Staples Retailing': 'Barang Konsumen Primer',
};

/**
 * IDX-IC sector for a TradingView sector/industry pair, or null when it cannot be determined
 * reliably (better to show nothing than a misleading sector). Values that are already IDX-IC
 * sector names pass through unchanged.
 */
export function toIdxSector(tvSector: string | null | undefined, tvIndustry: string | null | undefined): IdxSector | null {
   if (tvSector && (IDX_SECTORS as readonly string[]).includes(tvSector)) return tvSector as IdxSector;
   if (tvIndustry && INDUSTRY_TO_IDX[tvIndustry]) return INDUSTRY_TO_IDX[tvIndustry];
   if (tvSector && SECTOR_TO_IDX[tvSector]) return SECTOR_TO_IDX[tvSector];
   return null;
}

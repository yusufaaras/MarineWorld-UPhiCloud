export interface SectorCityOption {
  id: string;
  slug: string;
  domain: string;
  name: string;
  code: string;
  category: string;
}

export interface CanonicalRegionOption {
  code: string;
  slug: string;
  name: string;
  leadCopy: string;
}

export interface AdminTariffsConfig {
  starterPrice: string;
  growthPrice: string;
  enterprisePrice: string;
  sovereignPrice: string;
  flagshipAdPrice: string;
  districtsAdPrice: string;
  presenceAdPrice: string;
}

export const CANONICAL_REGIONS: CanonicalRegionOption[] = [
  {
    code: "GLOBAL",
    slug: "global",
    name: "Global Edition",
    leadCopy: "Worldwide charter operations, commercial fleets, superyacht registries, and global maritime networks.",
  },
  {
    code: "MEDITERRANEAN",
    slug: "mediterranean",
    name: "Mediterranean Edition",
    leadCopy: "Mediterranean charter fleets, luxury motor yachts, Adriatic refit clusters, and Riviera port hubs.",
  },
  {
    code: "WESTERN_EUROPE",
    slug: "western-europe",
    name: "Western Europe Edition",
    leadCopy: "Europe's commercial spine — deepwater port terminals, naval engineering, and maritime finance corridors.",
  },
  {
    code: "NORTHERN_EUROPE",
    slug: "northern-europe",
    name: "Northern Europe Edition",
    leadCopy: "Nordic offshore technology, autonomous vessel research, subsea systems, and Arctic navigation clusters.",
  },
  {
    code: "NORTH_AMERICA",
    slug: "north-america",
    name: "North America Edition",
    leadCopy: "Atlantic superyacht corridors, Gulf Coast workboat fleets, Great Lakes logistics, and Pacific innovation hubs.",
  },
  {
    code: "ASIA_PACIFIC",
    slug: "asia-pacific",
    name: "Asia Pacific Edition",
    leadCopy: "East Asian shipbuilding powerhouses, busy container trade lanes, and Australasian marine developments.",
  },
  {
    code: "CARIBBEAN",
    slug: "caribbean",
    name: "Caribbean Edition",
    leadCopy: "Island charter seasons, superyacht marina stops, duty-free marine hubs, and tropical fleet management.",
  },
  {
    code: "MIDDLE_EAST",
    slug: "middle-east",
    name: "Middle East Edition",
    leadCopy: "Gulf mega-marinas, maritime logistics hubs, energy transport fleets, and Arabian Gulf offshore developments.",
  },
];

export const SECTOR_CITIES: SectorCityOption[] = [
  { id: "marinecommerce", slug: "marinecommerce", domain: "MARINECOMMERCE.CITY", name: "Marine Commerce City", code: "REG 01", category: "Maritime Services, Ports, Marinas & Operations" },
  { id: "procurement", slug: "procurement", domain: "PROCUREMENT.CITY", name: "Procurement & Tenders City", code: "REG 02", category: "Maritime Services, Ports, Marinas & Operations" },
  { id: "supplychain", slug: "supplychain", domain: "SUPPLYCHAIN.CITY", name: "Supply Chain & Logistics City", code: "REG 03", category: "Maritime Services, Ports, Marinas & Operations" },
  { id: "yachtsales", slug: "yachtsales", domain: "YACHTSALES.CITY", name: "Yacht Sales & Brokerage", code: "REG 04", category: "Yachting, Charter & Maritime Lifestyle" },
  { id: "shipyard", slug: "shipyard", domain: "SHIPYARD.CITY", name: "Shipyard & Production", code: "REG 05", category: "Industrial Products, Equipment & Manufacturing" },
  { id: "boatbuilding", slug: "boatbuilding", domain: "BOATBUILDING.CITY", name: "Boatbuilding & Refit", code: "REG 06", category: "Industrial Products, Equipment & Manufacturing" },
  { id: "engineering", slug: "engineering", domain: "ENGINEERING.CITY", name: "Marine Engineering & Naval Architecture", code: "REG 07", category: "Industrial Products, Equipment & Manufacturing" },
  { id: "charter", slug: "charter", domain: "CHARTER.CITY", name: "Charter Fleets & Operations", code: "REG 08", category: "Yachting, Charter & Maritime Lifestyle" },
  { id: "marina", slug: "marina", domain: "MARINA.CITY", name: "Marina & Waterfront Berthing", code: "REG 09", category: "Maritime Services, Ports, Marinas & Operations" },
  { id: "port", slug: "port", domain: "PORT.CITY", name: "Commercial Ports & Terminals", code: "REG 10", category: "Maritime Services, Ports, Marinas & Operations" },
  { id: "fleetmanagement", slug: "fleetmanagement", domain: "FLEETMANAGEMENT.CITY", name: "Fleet Management & Operations", code: "REG 11", category: "Maritime Services, Ports, Marinas & Operations" },
  { id: "marineai", slug: "marineai", domain: "MARINEAI.CITY", name: "Maritime AI & Autonomy", code: "REG 12", category: "Maritime Technology & AI Systems" },
  { id: "digitaltwin", slug: "digitaltwin", domain: "DIGITALTWIN.CITY", name: "Digital Twin & Telemetry", code: "REG 13", category: "Maritime Technology & AI Systems" },
  { id: "marinedata", slug: "marinedata", domain: "MARINEDATA.CITY", name: "Maritime Data Feeds & Analytics", code: "REG 14", category: "Maritime Technology & AI Systems" },
  { id: "autonomousvessel", slug: "autonomousvessel", domain: "AUTONOMOUSVESSEL.CITY", name: "Autonomous Vessels & Robotics", code: "REG 15", category: "Maritime Technology & AI Systems" },
  { id: "marinecybersecurity", slug: "marinecybersecurity", domain: "MARINECYBERSECURITY.CITY", name: "Maritime Cyber Defense", code: "REG 16", category: "Maritime Technology & AI Systems" },
  { id: "yachtfinance", slug: "yachtfinance", domain: "YACHTFINANCE.CITY", name: "Marine Asset Financing & Leasing", code: "REG 17", category: "Legal, Finance & Compliance" },
  { id: "insuranceops", slug: "insuranceops", domain: "INSURANCEOPS.CITY", name: "Marine Insurance & P&I Ops", code: "REG 18", category: "Legal, Finance & Compliance" },
  { id: "marinelegal", slug: "marinelegal", domain: "MARINELEGAL.CITY", name: "Admiralty Law & Compliance", code: "REG 19", category: "Legal, Finance & Compliance" },
  { id: "offshore", slug: "offshore", domain: "OFFSHORE.CITY", name: "Offshore Energy & Platforms", code: "REG 20", category: "Offshore, Energy & Subsea" },
  { id: "subsea", slug: "subsea", domain: "SUBSEA.CITY", name: "Subsea Engineering & ROV", code: "REG 21", category: "Offshore, Energy & Subsea" },
  { id: "marinelifestyle", slug: "marinelifestyle", domain: "MARINELIFESTYLE.CITY", name: "Marine Lifestyle & Waterfront Culture", code: "REG 22", category: "Yachting, Charter & Maritime Lifestyle" },
  { id: "marinehospitality", slug: "marinehospitality", domain: "MARINEHOSPITALITY.CITY", name: "Superyacht Hospitality & Services", code: "REG 23", category: "Real Estate & Hospitality" },
  { id: "brokerage", slug: "brokerage", domain: "BROKERAGE.CITY", name: "Commercial Ship Brokerage", code: "REG 24", category: "Maritime Services, Ports, Marinas & Operations" },
  { id: "propulsion", slug: "propulsion", domain: "PROPULSION.CITY", name: "Marine Propulsion & Engines", code: "REG 25", category: "Industrial Products, Equipment & Manufacturing" },
  { id: "fabrication", slug: "fabrication", domain: "FABRICATION.CITY", name: "Marine Custom Fabrication", code: "REG 26", category: "Industrial Products, Equipment & Manufacturing" },
  { id: "steelworks", slug: "steelworks", domain: "STEELWORKS.CITY", name: "Marine Steel Structures", code: "REG 27", category: "Industrial Products, Equipment & Manufacturing" },
  { id: "aluminiumworks", slug: "aluminiumworks", domain: "ALUMINIUMWORKS.CITY", name: "Marine Aluminium Fabrication", code: "REG 28", category: "Industrial Products, Equipment & Manufacturing" },
  { id: "composites", slug: "composites", domain: "COMPOSITES.CITY", name: "Advanced Marine Composites & GRP", code: "REG 29", category: "Industrial Products, Equipment & Manufacturing" },
  { id: "marinematerials", slug: "marinematerials", domain: "MARINEMATERIALS.CITY", name: "Marine Coatings, Insulation & Materials", code: "REG 30", category: "Industrial Products, Equipment & Manufacturing" },
  { id: "hullsystems", slug: "hullsystems", domain: "HULLSYSTEMS.CITY", name: "Hull Structures, Tanks & Doors", code: "REG 31", category: "Industrial Products, Equipment & Manufacturing" },
  { id: "marineequipment", slug: "marineequipment", domain: "MARINEEQUIPMENT.CITY", name: "Marine Machinery, Pumps & Valves", code: "REG 32", category: "Industrial Products, Equipment & Manufacturing" },
  { id: "marineelectrical", slug: "marineelectrical", domain: "MARINEELECTRICAL.CITY", name: "Marine Electrical & Switchboards", code: "REG 33", category: "Industrial Products, Equipment & Manufacturing" },
  { id: "marineautomation", slug: "marineautomation", domain: "MARINEAUTOMATION.CITY", name: "Integrated Bridge & Automation Systems", code: "REG 34", category: "Industrial Products, Equipment & Manufacturing" },
  { id: "batterysystems", slug: "batterysystems", domain: "BATTERYSYSTEMS.CITY", name: "Marine Batteries & Energy Storage", code: "REG 35", category: "Industrial Products, Equipment & Manufacturing" },
  { id: "hybridpropulsion", slug: "hybridpropulsion", domain: "HYBRIDPROPULSION.CITY", name: "Hybrid Marine Propulsion", code: "REG 36", category: "Industrial Products, Equipment & Manufacturing" },
  { id: "powermanagement", slug: "powermanagement", domain: "POWERMANAGEMENT.CITY", name: "Power Management & Drives", code: "REG 37", category: "Industrial Products, Equipment & Manufacturing" },
  { id: "marinepiping", slug: "marinepiping", domain: "MARINEPIPING.CITY", name: "Marine Piping & Fluid Systems", code: "REG 38", category: "Industrial Products, Equipment & Manufacturing" },
  { id: "decksystems", slug: "decksystems", domain: "DECKSYSTEMS.CITY", name: "Deck Machinery, Winches & Cranes", code: "REG 39", category: "Industrial Products, Equipment & Manufacturing" },
  { id: "superyacht", slug: "superyacht", domain: "SUPERYACHT.CITY", name: "Superyacht Construction & Refit", code: "REG 40", category: "Industrial Products, Equipment & Manufacturing" },
  { id: "drydock", slug: "drydock", domain: "DRYDOCK.CITY", name: "Drydock & Ship Repair Facilities", code: "REG 41", category: "Industrial Products, Equipment & Manufacturing" },
  { id: "cleanpropulsion", slug: "cleanpropulsion", domain: "CLEANPROPULSION.CITY", name: "Clean Propulsion & Alternative Fuels", code: "REG 42", category: "Industrial Products, Equipment & Manufacturing" },
  { id: "marinerecycling", slug: "marinerecycling", domain: "MARINERECYCLING.CITY", name: "Green Ship Recycling & Dismantling", code: "REG 43", category: "Industrial Products, Equipment & Manufacturing" },
  { id: "marinelogistics", slug: "marinelogistics", domain: "MARINELOGISTICS.CITY", name: "Marine Logistics & Freight Coordination", code: "REG 44", category: "Maritime Services, Ports, Marinas & Operations" },
  { id: "refit", slug: "refit", domain: "REFIT.CITY", name: "Ship & Yacht Refit Modernization", code: "REG 45", category: "Maritime Services, Ports, Marinas & Operations" },
  { id: "technicalmanagement", slug: "technicalmanagement", domain: "TECHNICALMANAGEMENT.CITY", name: "Technical Vessel Management", code: "REG 46", category: "Maritime Services, Ports, Marinas & Operations" },
  { id: "vesseloperations", slug: "vesseloperations", domain: "VESSELOPERATIONS.CITY", name: "Vessel Operations & Planning", code: "REG 47", category: "Maritime Services, Ports, Marinas & Operations" },
  { id: "yachtmanagement", slug: "yachtmanagement", domain: "YACHTMANAGEMENT.CITY", name: "Yacht Management & Administration", code: "REG 48", category: "Yachting, Charter & Maritime Lifestyle" },
  { id: "crew", slug: "crew", domain: "CREW.CITY", name: "Maritime & Yacht Crew Placement", code: "REG 49", category: "Yachting, Charter & Maritime Lifestyle" },
  { id: "cruise", slug: "cruise", domain: "CRUISE.CITY", name: "Cruise Lines & Operations", code: "REG 50", category: "Yachting, Charter & Maritime Lifestyle" },
  { id: "watercraft", slug: "watercraft", domain: "WATERCRAFT.CITY", name: "Recreational Tenders & Watercraft", code: "REG 51", category: "Yachting, Charter & Maritime Lifestyle" },
  { id: "watersports", slug: "watersports", domain: "WATERSPORTS.CITY", name: "Water Sports & Marine Recreation", code: "REG 52", category: "Yachting, Charter & Maritime Lifestyle" },
  { id: "marinetourism", slug: "marinetourism", domain: "MARINETOURISM.CITY", name: "Marine & Coastal Tourism", code: "REG 53", category: "Yachting, Charter & Maritime Lifestyle" },
  { id: "marinedestination", slug: "marinedestination", domain: "MARINEDESTINATION.CITY", name: "Waterfront Destinations & Hubs", code: "REG 54", category: "Yachting, Charter & Maritime Lifestyle" },
  { id: "eventsatsea", slug: "eventsatsea", domain: "EVENTSATSEA.CITY", name: "Marine Regattas & Events at Sea", code: "REG 55", category: "Yachting, Charter & Maritime Lifestyle" },
  { id: "luxuryretail", slug: "luxuryretail", domain: "LUXURYRETAIL.CITY", name: "Marina & Coastal Luxury Retail", code: "REG 56", category: "Yachting, Charter & Maritime Lifestyle" },
  { id: "marinefashion", slug: "marinefashion", domain: "MARINEFASHION.CITY", name: "Yachting & Marine Fashion Apparel", code: "REG 57", category: "Yachting, Charter & Maritime Lifestyle" },
  { id: "marineaccessories", slug: "marineaccessories", domain: "MARINEACCESSORIES.CITY", name: "Marine & Luxury Accessories", code: "REG 58", category: "Yachting, Charter & Maritime Lifestyle" },
  { id: "luxurygoods", slug: "luxurygoods", domain: "LUXURYGOODS.CITY", name: "Bespoke Onboard Luxury Goods", code: "REG 59", category: "Yachting, Charter & Maritime Lifestyle" },
  { id: "marinedining", slug: "marinedining", domain: "MARINEDINING.CITY", name: "Waterfront & Marina Gastronomy", code: "REG 60", category: "Yachting, Charter & Maritime Lifestyle" },
  { id: "beachclub", slug: "beachclub", domain: "BEACHCLUB.CITY", name: "Waterfront Beach Clubs & Lounges", code: "REG 61", category: "Yachting, Charter & Maritime Lifestyle" },
  { id: "yachtconcierge", slug: "yachtconcierge", domain: "YACHTCONCIERGE.CITY", name: "Yacht Concierge & VIP Shore Services", code: "REG 62", category: "Yachting, Charter & Maritime Lifestyle" },
  { id: "offshorewind", slug: "offshorewind", domain: "OFFSHOREWIND.CITY", name: "Offshore Wind Farms & Cabling", code: "REG 63", category: "Offshore, Energy & Subsea" },
  { id: "oceanenergy", slug: "oceanenergy", domain: "OCEANENERGY.CITY", name: "Wave & Tidal Marine Renewable Energy", code: "REG 64", category: "Offshore, Energy & Subsea" },
  { id: "marineinfra", slug: "marineinfra", domain: "MARINEINFRA.CITY", name: "Marine Civil Works & Coastal Structures", code: "REG 65", category: "Offshore, Energy & Subsea" },
  { id: "underwatertech", slug: "underwatertech", domain: "UNDERWATERTECH.CITY", name: "Underwater Robotics, ROV & Sonar", code: "REG 66", category: "Offshore, Energy & Subsea" },
  { id: "villa", slug: "villa", domain: "VILLA.CITY", name: "Waterfront Luxury Estates & Villas", code: "REG 67", category: "Real Estate & Hospitality" },
  { id: "residence", slug: "residence", domain: "RESIDENCE.CITY", name: "Waterfront Serviced & Branded Residences", code: "REG 68", category: "Real Estate & Hospitality" },
  { id: "waterfrontrealestate", slug: "waterfrontrealestate", domain: "WATERFRONTREALESTATE.CITY", name: "Waterfront Commercial Real Estate", code: "REG 69", category: "Real Estate & Hospitality" },
  { id: "marinadevelopment", slug: "marinadevelopment", domain: "MARINADEVELOPMENT.CITY", name: "Marina Masterplanning & Development", code: "REG 70", category: "Real Estate & Hospitality" },
  { id: "hotel", slug: "hotel", domain: "HOTEL.CITY", name: "Waterfront & Marina Hotels", code: "REG 71", category: "Real Estate & Hospitality" },
  { id: "resort", slug: "resort", domain: "RESORT.CITY", name: "Integrated Coastal & Marina Resorts", code: "REG 72", category: "Real Estate & Hospitality" },
  { id: "registries", slug: "registries", domain: "REGISTRIES.CITY", name: "Flag-State & Ship Registries", code: "REG 73", category: "Industry Governance, Associations & Clusters" },
  { id: "governance", slug: "governance", domain: "GOVERNANCE.CITY", name: "Maritime Regulatory Governance", code: "REG 74", category: "Industry Governance, Associations & Clusters" },
  { id: "identity", slug: "identity", domain: "IDENTITY.CITY", name: "Verified Corporate Identity & Trust", code: "REG 75", category: "Industry Governance, Associations & Clusters" },
  { id: "ecosystem", slug: "ecosystem", domain: "ECOSYSTEM.CITY", name: "Organizational Ecosystem Hubs", code: "REG 76", category: "Industry Governance, Associations & Clusters" },
  { id: "associations", slug: "associations", domain: "ASSOCIATIONS.CITY", name: "Maritime Trade & Professional Bodies", code: "REG 77", category: "Industry Governance, Associations & Clusters" },
  { id: "chambers", slug: "chambers", domain: "CHAMBERS.CITY", name: "Maritime Chambers of Commerce", code: "REG 78", category: "Industry Governance, Associations & Clusters" },
  { id: "clusters", slug: "clusters", domain: "CLUSTERS.CITY", name: "Regional Maritime Clusters & Tech Hubs", code: "REG 79", category: "Industry Governance, Associations & Clusters" },
  { id: "compliance", slug: "compliance", domain: "COMPLIANCE.CITY", name: "Maritime Environmental & Safety Compliance", code: "REG 80", category: "Legal, Finance & Compliance" },
  { id: "classification", slug: "classification", domain: "CLASSIFICATION.CITY", name: "Vessel Classification & Statutory Survey", code: "REG 81", category: "Legal, Finance & Compliance" },
  { id: "flagregistry", slug: "flagregistry", domain: "FLAGREGISTRY.CITY", name: "Vessel Registration & Flag Administration", code: "REG 82", category: "Legal, Finance & Compliance" },
];

export const DEFAULT_PROPERTY_TARIFFS: AdminTariffsConfig = {
  starterPrice: "299",
  growthPrice: "599",
  enterprisePrice: "2499",
  sovereignPrice: "14900",
  flagshipAdPrice: "45000",   // $3,750/month
  districtsAdPrice: "18000",  // $1,500/month
  presenceAdPrice: "4800",    // $400/month
};

const STORAGE_TARIFFS_KEY = "mw_admin_tariffs_v2";

export function getStoredTariffs(): AdminTariffsConfig {
  if (typeof window === "undefined") return DEFAULT_PROPERTY_TARIFFS;
  try {
    const raw = localStorage.getItem(STORAGE_TARIFFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { ...DEFAULT_PROPERTY_TARIFFS, ...parsed };
    }
  } catch (e) {
    console.warn("[Tariffs] Storage lookup fallback:", e);
  }
  return DEFAULT_PROPERTY_TARIFFS;
}

export function saveStoredTariffs(tariffs: Partial<AdminTariffsConfig>): void {
  if (typeof window === "undefined") return;
  try {
    const current = getStoredTariffs();
    const updated = { ...current, ...tariffs };
    localStorage.setItem(STORAGE_TARIFFS_KEY, JSON.stringify(updated));
    window.dispatchEvent(new Event("mw_admin_tariffs_updated"));
  } catch (e) {
    console.warn("[Tariffs] Storage write fallback:", e);
  }
}

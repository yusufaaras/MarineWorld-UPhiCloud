import React, { useState, useMemo } from "react";
import {
  Compass,
  Box,
  Layers,
  Ruler,
  FileCode,
  ShieldCheck,
  CheckCircle2,
  Eye,
  RotateCw,
  Info,
  Ship,
  Anchor,
  Activity,
  ChevronLeft,
  ChevronRight,
  Zap,
  Radio,
  Sliders,
  Maximize2,
  Minimize2,
  Camera,
  Search,
  Download,
  FileText,
  FileBadge,
  Layout,
  Crosshair,
  FileSpreadsheet,
  File,
  ExternalLink,
  Plus,
  Minus,
} from "lucide-react";
import type {
  CompanyOffering,
  OfferingMediaItem,
  OfferingGroundingSource,
  BlueprintModelArchetype,
  TechnicalDrawingItem,
  DrawingTypeCode,
} from "@/lib/types";

export interface TechnicalBlueprint3DViewerProps {
  offering: CompanyOffering;
  onOpenLightbox?: (media: OfferingMediaItem) => void;
  onSwitchToOperationalImagery?: () => void;
  onClose?: () => void;
  onToggleExpand?: () => void;
  isExpanded?: boolean;
  operationalImageryCount?: number;
  mediaGallery?: OfferingMediaItem[];
  className?: string;
}

export type VesselBlueprintViewMode = "isometric" | "cutawayGA" | "outboardProfile" | "deckPlan" | "uploadedDrawing";

export interface ShipCompartmentInfo {
  id: string;
  name: string;
  category: string;
  frameStations: string;
  description: string;
  specDetails: string;
  solasCode: string;
}

export const SHIP_COMPARTMENTS: ShipCompartmentInfo[] = [
  {
    id: "wheelhouse",
    name: "Navigation Bridge / Wheelhouse",
    category: "Command & Navigation",
    frameStations: "FR 18 - 32 (Deck 4)",
    description: "Integrated Bridge System (IBS) with 360° visibility, ECDIS consoles, X/S-band radar controls, and port/starboard bridge wing docking consoles.",
    specDetails: "Anti-reflective forward raked glazing, Solas Chapter V compliant, GMDSS Area A3 station.",
    solasCode: "SOLAS V/Reg.15 (Bridge Design)",
  },
  {
    id: "engineroom",
    name: "Main Engine Room & Propulsion Plant",
    category: "Machinery & Power",
    frameStations: "FR 14 - 38 (Hold Bottom)",
    description: "Medium-speed marine propulsion diesel engine linked to reduction gearbox, shaft line, and controllable pitch propeller (CPP). Auxiliary diesel generators and centralized Engine Control Room (ECR).",
    specDetails: "IMO Tier III NOx compliant, dual-fuel LNG/MGO ready, shaft alternator 800 kW.",
    solasCode: "SOLAS II-1/Part C (Machinery)",
  },
  {
    id: "cargo1",
    name: "Cargo Hold No. 1 & 2 (Weather Deck)",
    category: "Cargo & Stowage",
    frameStations: "FR 42 - 110 (Main Deck)",
    description: "Double-skinned box-shaped cargo holds with hydraulic folding hatch covers, container socket fittings, and heavy-duty deck cargo cranes.",
    specDetails: "Grain/Bulk fitted, CO2 fire suppression installed, 15 t/m² tank top load rating.",
    solasCode: "SOLAS XII (Bulk Carrier Safety)",
  },
  {
    id: "bowthruster",
    name: "Bow Maneuvering Thruster Room",
    category: "Maneuvering & Dynamic Positioning",
    frameStations: "FR 118 - 126 (Forepeak Lower)",
    description: "Tunnel thruster unit with 4-blade controllable pitch impeller in Kort nozzle driven by variable-frequency electric motor for high precision harbor docking and DP-1 holding.",
    specDetails: "750 kW transverse thrust, grid protection bars, dual hydraulic power packs.",
    solasCode: "DNV DPS-1 / DP-2 Redundancy",
  },
  {
    id: "forepeak",
    name: "Forepeak Tank & Bulbous Bow",
    category: "Hull & Ballast",
    frameStations: "FR 126 - Stem (FP)",
    description: "Hydrodynamically optimized bulbous bow for reduced wave resistance. Watertight collision bulkhead separating forepeak water ballast tank from chain locker.",
    specDetails: "Collision bulkhead positioned at 0.08L from FP, high tensile ice-strengthened steel plating.",
    solasCode: "SOLAS II-1/Reg.12 (Collision Bulkhead)",
  },
  {
    id: "steering",
    name: "Steering Gear Flat & Horn Rudder",
    category: "Steering & Maneuvering",
    frameStations: "FR 0 - 14 (Aft Peak)",
    description: "Dual electro-hydraulic ram steering gear operating semi-balanced streamline rudder with flap. Autonomous backup steering stand with emergency power feeder.",
    specDetails: "Hard over 35° port to 35° starboard in under 28 seconds at maximum service speed.",
    solasCode: "SOLAS II-1/Reg.29 (Steering Gear)",
  },
  {
    id: "forecastle",
    name: "Forecastle Deck & Anchor Windlass",
    category: "Mooring & Anchoring",
    frameStations: "FR 115 - Stem (Forecastle)",
    description: "Twin combined anchor windlass and mooring winches with warping heads, roller fairleads, chain stoppers, and high-holding-power (HHP) balance anchors.",
    specDetails: "Grade U3 48mm anchor chain, 120 kN nominal pull, hydraulic self-tensioning winches.",
    solasCode: "OCIMF Mooring Standards",
  },
];

export const PROPULSION_COMPARTMENTS: ShipCompartmentInfo[] = [
  {
    id: "propeller",
    name: "Controllable Pitch Propeller (CPP)",
    category: "Hydrodynamics & Thrust",
    frameStations: "Aft Propeller Hub",
    description: "High-skew 4-blade controllable pitch propeller with internal hydraulic blade pitch control mechanism.",
    specDetails: "Nickel-aluminum bronze (Cu3) casting, ISO 484 Class I accuracy.",
    solasCode: "DNV Propulsion Notation",
  },
  {
    id: "nozzle",
    name: "Kort Accelerating Nozzle Duct",
    category: "Thrust Augmentation",
    frameStations: "Impeller Perimeter",
    description: "Hydrodynamically profiled accelerating duct generating up to 30% additional bollard pull at low transit speeds.",
    specDetails: "Stainless steel 316L inner wear ring, sacrificial anode cathode protection.",
    solasCode: "ABS Towing & DP-2",
  },
  {
    id: "lowergearbox",
    name: "Lower Bevel Reduction Gearbox",
    category: "Mechanical Transmission",
    frameStations: "Underwater Pod Housing",
    description: "Spiral bevel gear set transferring power from vertical drive shaft to horizontal propeller shaft line.",
    specDetails: "Carburized & ground case-hardened alloy steel, pressurized synthetic oil lubrication.",
    solasCode: "AGMA 6011-J14 Marine Class",
  },
  {
    id: "steerdrive",
    name: "360° Azimuth Steering Head & Slewing Ring",
    category: "Vector Maneuvering",
    frameStations: "Hull Well Flange",
    description: "Continuous 360-degree endless rotation driven by dual hydraulic/electric steering motors for omnidirectional thrust vectoring.",
    specDetails: "Triple-row roller slewing bearing, redundant steering feedback encoders.",
    solasCode: "SOLAS II-1/Reg.29 Steering",
  },
  {
    id: "upperdrive",
    name: "Permanent Magnet Electric Motor / Prime Mover",
    category: "Drive & Power",
    frameStations: "Engine Flat Mounting",
    description: "Compact high-efficiency permanent magnet synchronous motor with variable frequency drive (VFD) speed control.",
    specDetails: "Water-glycol cooled stator, IP56 marine enclosure, PT100 thermal telemetry.",
    solasCode: "IEC 60092-301 Marine Electrics",
  },
];

export const SENSOR_COMPARTMENTS: ShipCompartmentInfo[] = [
  {
    id: "transducer",
    name: "Piezoelectric Transducer Array Face",
    category: "Acoustic Transceiver",
    frameStations: "Fore Array Aperture",
    description: "Matrix of 1-3 composite piezoelectric ceramic elements providing wideband acoustic transmission and multi-beam reception.",
    specDetails: "Acoustically matched polyurethane encapsulation, low side-lobe shading.",
    solasCode: "ISO 17025 Hydroacoustic Cal",
  },
  {
    id: "pressurehull",
    name: "Titanium Subsea Pressure Vessel",
    category: "Enclosure & Structural",
    frameStations: "Main Canister Body",
    description: "Seamless Grade 5 Titanium pressure housing rated for deep subsea immersion with dual O-ring face seals.",
    specDetails: "Full ocean depth rated (6000m hydro-tested), hard anodized anti-corrosion barrier.",
    solasCode: "ASME PVHO-1 Subsea Vessel",
  },
  {
    id: "dspcore",
    name: "Internal Digital Signal Processor (DSP)",
    category: "Signal Processing & Computing",
    frameStations: "Internal Card Cage",
    description: "Ultra-low-noise analog front end with 24-bit ADCs and onboard beamforming FPGA for real-time target Doppler extraction.",
    specDetails: "Precision rubidium clock reference, Gigabit Ethernet / optical telemetry.",
    solasCode: "MIL-STD-810G Marine Rugged",
  },
  {
    id: "connector",
    name: "High-Pressure Wet-Mate Bulkhead Connector",
    category: "Power & Data Telemetry",
    frameStations: "Aft End Cap Penetrator",
    description: "Subsea mateable connector with gold-plated contacts rated to 700 bar differential pressure.",
    specDetails: "Hybrid optical-electrical configuration, vulcanized neoprene boot relief.",
    solasCode: "Subsea Tech Cert Class 1",
  },
];

export const DECK_COMPARTMENTS: ShipCompartmentInfo[] = [
  {
    id: "drum",
    name: "Lebus Grooved Spooling Drum",
    category: "Cable Handling",
    frameStations: "Main Winch Core",
    description: "Precision CNC Lebus grooved spooling drum ensuring multi-layer wire rope spooling without crushing or crossover.",
    specDetails: "Forged alloy steel barrel, heavy duty side flanges rated to 1.5x breaking load.",
    solasCode: "OCIMF Mooring Guidelines",
  },
  {
    id: "hydraulicmotor",
    name: "Radial Piston Hydraulic Motor & Planetary Gearbox",
    category: "Drive & Torque",
    frameStations: "Drive Flange Mount",
    description: "High-torque multi-stroke radial piston hydraulic motor coupled with enclosed multi-stage planetary reduction gear.",
    specDetails: "Continuous holding torque with dynamic load control valve block.",
    solasCode: "DNV Lifting Appliances",
  },
  {
    id: "brakeband",
    name: "Failsafe Spring-Applied Hydraulic Band Brake",
    category: "Holding & Safety",
    frameStations: "Drum Flange Perimeter",
    description: "Spring-loaded fail-safe band brake with automatic hydraulic release on winch drive command.",
    specDetails: "Non-asbestos woven friction lining, manual emergency screw-down override.",
    solasCode: "SOLAS II-1/Part A-1 Mooring",
  },
  {
    id: "foundation",
    name: "Structural I-Beam Foundation Bedplate",
    category: "Structural Interface",
    frameStations: "Deck Structural Tie-in",
    description: "Heavy structural steel bedplate reinforced with gusset plates distributing overturning moments into deck reinforced framing.",
    specDetails: "Grade DH36 marine steel, fitted chocks and high tensile Grade 10.9 hold-down studs.",
    solasCode: "IACS Deck Machinery Standard",
  },
];

export const POWER_COMPARTMENTS: ShipCompartmentInfo[] = [
  {
    id: "engineblock",
    name: "Dual-Fuel Medium-Speed Engine Block",
    category: "Thermodynamics & Power",
    frameStations: "Cylinder Bedplate",
    description: "Modular nodular cast iron crankcase with high-pressure common rail diesel pilot injection and port gas injection valves.",
    specDetails: "IMO Tier III compliant via SCR/LNG, cylinder pressure sensors on each head.",
    solasCode: "IGF Code & SOLAS II-1",
  },
  {
    id: "turbocharger",
    name: "Exhaust Gas Turbocharger & Charge Air Cooler",
    category: "Aspiration & Boost",
    frameStations: "Aft Free End Manifold",
    description: "High-pressure single-stage turbocharger with variable turbine geometry delivering optimal air mass flow across load range.",
    specDetails: "Titanium compressor wheel, integrated water-cooled intercooler manifold.",
    solasCode: "MARPOL Annex VI NOx Tier III",
  },
  {
    id: "alternator",
    name: "Brushless Synchronous Marine Alternator",
    category: "Electrical Generation",
    frameStations: "Flywheel Direct Coupling",
    description: "Direct-coupled 3-phase 4-pole synchronous alternator with digital automatic voltage regulator (AVR) and IP44 marine drip-proof enclosure.",
    specDetails: "Class H insulation with Class F temperature rise, vacuum-pressure impregnated windings.",
    solasCode: "IEC 60092-301 Electrical Gen",
  },
  {
    id: "skidmount",
    name: "Resilient Acoustic Base Skid",
    category: "Vibration & Foundation",
    frameStations: "Common Structural Skid",
    description: "Heavy fabricated common base frame with multi-directional rubber anti-vibration mounts isolating structure-borne noise.",
    specDetails: "DNV Silent-E certified mounts, internal lube oil sump and drain valves.",
    solasCode: "DNV Silent-E Acoustic Notation",
  },
];

export const GENERAL_COMPARTMENTS: ShipCompartmentInfo[] = [
  {
    id: "enclosure",
    name: "Primary Modular Enclosure / Chassis",
    category: "Chassis & Containment",
    frameStations: "Unit Frame Assembly",
    description: "Rigid marine-grade aluminum/stainless steel protective enclosure with vibration damping and IP67 ingress protection.",
    specDetails: "Corrosion resistant powder coat, captive stainless fasteners, integrated lifting lugs.",
    solasCode: "IACS Marine Standard",
  },
  {
    id: "internals",
    name: "Core Operational Sub-System",
    category: "Core Assembly",
    frameStations: "Internal Bay",
    description: "Central mechanical/electrical functional module engineered for continuous 24/7 marine duty cycle.",
    specDetails: "Built to ISO marine environmental and vibration test standards.",
    solasCode: "ISO 9001 / Marine Type Approval",
  },
];

export function extractKeySpecs(offering: CompanyOffering) {
  const specs = offering.specifications || {};
  const entries = Object.entries(specs);
  const tb = offering.technicalBlueprint;
  const cd = tb?.customDimensions || {};
  
  const findSpec = (patterns: RegExp[], fallback: string) => {
    for (const [k, v] of entries) {
      if (patterns.some((p) => p.test(k))) return v;
    }
    return fallback;
  };

  const length = cd.length || findSpec([/length/i, /loa/i, /overall length/i, /^l$/i, /uzunluk/i], "148.50 m");
  const lbp = findSpec([/lbp/i, /between perpendiculars/i], "139.20 m");
  const width = cd.beam || findSpec([/width/i, /beam/i, /breadth/i, /^w$/i, /^b$/i, /genişlik/i], "23.40 m");
  const depth = cd.depth || cd.height || findSpec([/depth/i, /moulded depth/i, /^d$/i, /derinlik/i], "11.80 m");
  const draft = cd.draft || findSpec([/draft/i, /draught/i, /design draft/i, /su çekimi/i], "7.60 m");
  const deadweight = cd.deadweight || findSpec([/deadweight/i, /dwt/i, /carrying capacity/i, /tonaj/i], "14,500 DWT");
  const grossTonnage = findSpec([/gross tonnage/i, /gt/i], "9,850 GT");
  const power = cd.power || findSpec([/power/i, /engine/i, /thrust/i, /output/i, /güç/i], "6,400 kW (8,700 BHP)");
  const speed = cd.speed || findSpec([/speed/i, /service speed/i, /hız/i, /rpm/i], "14.8 Knots");
  const diameter = cd.diameter || findSpec([/diameter/i, /çap/i, /propeller/i], "2,400 mm");
  const weight = cd.weight || findSpec([/weight/i, /ağırlık/i, /mass/i], "18,500 kg");
  const classNotation = tb?.approvalClass || findSpec([/class/i, /notation/i, /approval/i], offering.certifications?.[0] || "DNV +1A1 GENERAL CARGO / ICE-1A");

  return { length, lbp, width, depth, draft, deadweight, grossTonnage, power, speed, diameter, weight, classNotation, allSpecs: entries };
}

export interface DrawingTypeMeta {
  id: DrawingTypeCode;
  label: string;
  format: "PDF" | "PNG" | "CAD";
  pages: number;
  subtext: string;
  category: string;
  scale: string;
  fileName: string;
  fileSize: string;
  fileUrl?: string;
  previewUrl?: string;
  canvasUrl?: string;
  icon: React.ComponentType<{ className?: string }>;
}

export function TechnicalBlueprint3DViewer({
  offering,
  onOpenLightbox,
  onSwitchToOperationalImagery,
  onClose,
  onToggleExpand,
  isExpanded = false,
  operationalImageryCount,
  mediaGallery,
  className = "",
}: TechnicalBlueprint3DViewerProps) {
  const specs = extractKeySpecs(offering);
  const tb = offering.technicalBlueprint;

  const archetype: BlueprintModelArchetype = tb?.modelArchetype || (
    offering.category?.toLowerCase().includes("propulsion") || offering.name?.toLowerCase().includes("thruster") || offering.name?.toLowerCase().includes("propeller") ? "propulsion" :
    offering.category?.toLowerCase().includes("sensor") || offering.name?.toLowerCase().includes("sonar") || offering.name?.toLowerCase().includes("radar") ? "sensor" :
    offering.category?.toLowerCase().includes("winch") || offering.name?.toLowerCase().includes("crane") || offering.name?.toLowerCase().includes("deck") ? "deck" :
    offering.category?.toLowerCase().includes("power") || offering.name?.toLowerCase().includes("generator") || offering.name?.toLowerCase().includes("battery") ? "power" :
    offering.category?.toLowerCase().includes("pump") || offering.name?.toLowerCase().includes("pump") ? "general" :
    "vessel"
  );

  const isEquipmentOrMachinery =
    archetype !== "vessel" ||
    offering.name?.toLowerCase().includes("pump") ||
    offering.name?.toLowerCase().includes("mwp") ||
    offering.category?.toLowerCase().includes("equipment") ||
    offering.category?.toLowerCase().includes("machinery") ||
    offering.category?.toLowerCase().includes("system");

  const categoryBreadcrumb = isEquipmentOrMachinery
    ? `MARINE EQUIPMENT // ${offering.category?.toUpperCase() || (offering.name?.toLowerCase().includes("pump") ? "CENTRIFUGAL PUMP" : "TECHNICAL MACHINERY")}`
    : `NAVAL ARCHITECTURE // GENERAL ARRANGEMENT (GA)`;

  const scaleBadge = tb?.scale || (isEquipmentOrMachinery ? "1:25" : "1:100 Metric");

  const compartmentsList =
    archetype === "propulsion" ? PROPULSION_COMPARTMENTS :
    archetype === "sensor" ? SENSOR_COMPARTMENTS :
    archetype === "deck" ? DECK_COMPARTMENTS :
    archetype === "power" ? POWER_COMPARTMENTS :
    archetype === "general" ? GENERAL_COMPARTMENTS :
    SHIP_COMPARTMENTS;

  // 8 Standard Naval / Engineering Drawing Types matching the exact UI specification
  const standardDrawingTypes: DrawingTypeMeta[] = useMemo(() => {
    if (isEquipmentOrMachinery) {
      return [
        {
          id: "general_arrangement",
          label: "General Arrangement",
          format: "PDF",
          pages: 1,
          subtext: "PDF · 1 page",
          category: categoryBreadcrumb,
          scale: scaleBadge,
          fileName: "General_Arrangement.pdf",
          fileSize: "—",
          previewUrl: undefined,
          canvasUrl: undefined,
          icon: Layers,
        },
        {
          id: "side_view",
          label: "Side View",
          format: "PNG",
          pages: 1,
          subtext: "PNG · 1 page",
          category: "MECHANICAL ELEVATION // SIDE VIEW",
          scale: scaleBadge,
          fileName: "Side_View.png",
          fileSize: "—",
          previewUrl: undefined,
          canvasUrl: undefined,
          icon: Sliders,
        },
        {
          id: "top_view",
          label: "Top View",
          format: "PDF",
          pages: 1,
          subtext: "PDF · 1 page",
          category: "BASEPLATE ENGINEERING // TOP VIEW",
          scale: scaleBadge,
          fileName: "Top_View.pdf",
          fileSize: "—",
          previewUrl: undefined,
          canvasUrl: undefined,
          icon: Compass,
        },
        {
          id: "section_view",
          label: "Section View",
          format: "PDF",
          pages: 1,
          subtext: "PDF · 1 page",
          category: "HYDRAULIC SECTION // SECTION VIEW",
          scale: scaleBadge,
          fileName: "Section_View.pdf",
          fileSize: "—",
          previewUrl: undefined,
          canvasUrl: undefined,
          icon: Crosshair,
        },
        {
          id: "layout_plan",
          label: "Layout Plan",
          format: "PDF",
          pages: 1,
          subtext: "PDF · 1 page",
          category: "INSTALLATION PLAN // LAYOUT PLAN",
          scale: scaleBadge,
          fileName: "Layout_Plan.pdf",
          fileSize: "—",
          previewUrl: undefined,
          canvasUrl: undefined,
          icon: Layout,
        },
        {
          id: "isometric_view",
          label: "Isometric View",
          format: "PNG",
          pages: 1,
          subtext: "PNG · 1 page",
          category: "3D CAD MODEL // ISOMETRIC PROJECTION",
          scale: scaleBadge,
          fileName: "3D_Isometric_Model.cad",
          fileSize: "—",
          previewUrl: undefined,
          canvasUrl: undefined,
          icon: Box,
        },
        {
          id: "detail_drawing",
          label: "Detail Drawing",
          format: "PDF",
          pages: 1,
          subtext: "PDF · 1 page",
          category: "MECHANICAL ASSEMBLY // DETAIL DRAWING",
          scale: "1:10 Metric",
          fileName: "Detail_Drawing.pdf",
          fileSize: "—",
          previewUrl: undefined,
          canvasUrl: undefined,
          icon: Search,
        },
        {
          id: "other",
          label: "Other",
          format: "PDF",
          pages: 1,
          subtext: "PDF · 1 page",
          category: "TECHNICAL CERTIFICATION // COMPLIANCE",
          scale: "Reference Scale",
          fileName: "Technical_Certificate.pdf",
          fileSize: "—",
          previewUrl: undefined,
          canvasUrl: undefined,
          icon: FileCode,
        },
      ];
    }

    return [
      {
        id: "general_arrangement",
        label: "General Arrangement",
        format: "PDF",
        pages: 1,
        subtext: "PDF · 1 page",
        category: "NAVAL ARCHITECTURE // GENERAL ARRANGEMENT (GA)",
        scale: tb?.scale || "1:100 Metric",
        fileName: "General_Arrangement.pdf",
        fileSize: "—",
        previewUrl: undefined,
        canvasUrl: undefined,
        icon: Ship,
      },
      {
        id: "layout_plan",
        label: "Layout Plan",
        format: "PDF",
        pages: 1,
        subtext: "PDF · 1 page",
        category: "INTERIOR ARCHITECTURE // MAIN DECK & CABIN LAYOUT",
        scale: "1:50 Metric",
        fileName: "Layout_Plan.pdf",
        fileSize: "—",
        previewUrl: undefined,
        canvasUrl: undefined,
        icon: Layout,
      },
      {
        id: "section_view",
        label: "Section View",
        format: "PDF",
        pages: 1,
        subtext: "PDF · 1 page",
        category: "HULL ENGINEERING // MIDSHIP & LONGITUDINAL SECTION",
        scale: "1:50 Metric",
        fileName: "Section_View.pdf",
        fileSize: "—",
        previewUrl: undefined,
        canvasUrl: undefined,
        icon: Crosshair,
      },
      {
        id: "side_view",
        label: "Side View",
        format: "PNG",
        pages: 1,
        subtext: "PNG · 1 page",
        category: "NAVAL EXTERIOR // OUTBOARD PROFILE & SHEER PLAN",
        scale: "1:100 Metric",
        fileName: "Side_View.png",
        fileSize: "—",
        previewUrl: undefined,
        canvasUrl: undefined,
        icon: Anchor,
      },
      {
        id: "top_view",
        label: "Top View",
        format: "PDF",
        pages: 1,
        subtext: "PDF · 1 page",
        category: "DECK ENGINEERING // FLYBRIDGE & RIGGING PLAN",
        scale: "1:100 Metric",
        fileName: "Top_View.pdf",
        fileSize: "—",
        previewUrl: undefined,
        canvasUrl: undefined,
        icon: Ruler,
      },
      {
        id: "isometric_view",
        label: "Isometric View",
        format: "PNG",
        pages: 1,
        subtext: "PNG · 1 page",
        category: "3D CAD MODEL // FULL ISOMETRIC PROJECTION",
        scale: "1:75 Isometric",
        fileName: "3D_Isometric_Model.cad",
        fileSize: "—",
        previewUrl: undefined,
        canvasUrl: undefined,
        icon: Box,
      },
      {
        id: "detail_drawing",
        label: "Detail Drawing",
        format: "PDF",
        pages: 1,
        subtext: "PDF · 1 page",
        category: "MECHANICAL ASSEMBLY // PROPULSION & SHAFTING DETAILS",
        scale: "1:20 Metric",
        fileName: "Detail_Drawing_Assembly.pdf",
        fileSize: "—",
        previewUrl: undefined,
        canvasUrl: undefined,
        icon: Search,
      },
      {
        id: "other",
        label: "Other",
        format: "PDF",
        pages: 1,
        subtext: "PDF · 1 page",
        category: "CLASSIFICATION & STABILITY // CERTIFICATE & HYDROSTATICS",
        scale: "Reference Scale",
        fileName: "Naval_Certificate_Schematic.pdf",
        fileSize: "—",
        previewUrl: undefined,
        canvasUrl: undefined,
        icon: FileCode,
      },
    ];
  }, [tb?.scale, isEquipmentOrMachinery, categoryBreadcrumb, scaleBadge]);

  // Merge with any uploaded drawings from Firestore technicalBlueprint
  const drawingList: DrawingTypeMeta[] = useMemo(() => {
    const uploadedDrawings = tb?.drawings || [];
    return standardDrawingTypes.map((std) => {
      const match = uploadedDrawings.find(
        (u) =>
          u.type?.toLowerCase() === std.id.toLowerCase() ||
          u.label?.toLowerCase() === std.label.toLowerCase() ||
          (u.id && u.id.toLowerCase() === std.id.toLowerCase())
      );
      if (match && match.fileUrl) {
        const userImg =
          match.previewImages && match.previewImages.length > 0
            ? match.previewImages[0]
            : match.fileUrl;
        return {
          ...std,
          fileName: match.fileName || std.fileName,
          format: (match.fileFormat as any) || std.format,
          fileSize: match.fileSize || std.fileSize,
          pages: match.pageCount || std.pages,
          subtext: `${match.fileFormat || std.format} · ${match.pageCount || std.pages} ${
            (match.pageCount || std.pages) > 1 ? "pages" : "page"
          }`,
          fileUrl: match.fileUrl,
          previewUrl: userImg,
          canvasUrl: userImg,
        };
      }
      if (tb?.cadFileUrl && std.id === "general_arrangement") {
        return {
          ...std,
          fileName: tb.cadFileName || std.fileName,
          format: (tb.cadFileType as any) || std.format,
          fileSize: tb.cadFileSize || std.fileSize,
          fileUrl: tb.cadFileUrl,
          previewUrl: tb.cadFileUrl,
          canvasUrl: tb.cadFileUrl,
        };
      }
      return {
        ...std,
        fileUrl: undefined,
        previewUrl: undefined,
        canvasUrl: undefined,
      };
    });
  }, [standardDrawingTypes, tb?.drawings, tb?.cadFileUrl, tb?.cadFileName, tb?.cadFileType, tb?.cadFileSize]);

  const [selectedDrawingType, setSelectedDrawingType] = useState<DrawingTypeCode>("general_arrangement");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const viewerContainerRef = React.useRef<HTMLDivElement>(null);
  const [selectedCompartment, setSelectedCompartment] = useState<string>(compartmentsList[0].id);
  const [hoveredCompartment, setHoveredCompartment] = useState<string | null>(null);

  React.useEffect(() => {
    setZoomLevel(1);
    setCurrentPage(1);
  }, [selectedDrawingType]);

  const activeDrawing = useMemo(() => {
    return drawingList.find((d) => d.id === selectedDrawingType) || drawingList[0];
  }, [drawingList, selectedDrawingType]);

  const dwgNumber = tb?.drawingNumber || `DWG-MW-${(offering.code || offering.id || "AZI").slice(0, 5).toUpperCase()}-0-3D-GA`;
  const approvalClass = tb?.approvalClass || offering.certifications?.[0] || "CE Category A";

  const totalImageryCount = operationalImageryCount !== undefined
    ? operationalImageryCount
    : (mediaGallery?.length || offering.mediaReferences?.length || offering.media?.length || 8);

  const allMediaItems = useMemo(() => {
    return (mediaGallery || offering.mediaReferences || offering.media || []).filter(
      (m) => m.type !== "drawing" && !(m as any).type?.includes("drawing")
    );
  }, [mediaGallery, offering.mediaReferences, offering.media]);

  const handleDownload = () => {
    const url = activeDrawing.fileUrl || activeDrawing.previewUrl;
    if (!url) return;
    const link = document.createElement("a");
    link.href = url;
    link.download = activeDrawing.fileName || `${offering.name}_${activeDrawing.label.replace(/\s+/g, "_")}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleFullscreenToggle = () => {
    if (onToggleExpand) {
      onToggleExpand();
      return;
    }
    const container = viewerContainerRef.current;
    if (container) {
      if (!document.fullscreenElement) {
        container.requestFullscreen?.().catch(() => {
          if (onOpenLightbox && (activeDrawing.fileUrl || activeDrawing.previewUrl)) {
            onOpenLightbox({
              id: `blueprint-${activeDrawing.id}`,
              url: (activeDrawing.fileUrl || activeDrawing.previewUrl)!,
              title: `${offering.name} — ${activeDrawing.label}`,
              type: "drawing",
            });
          }
        });
      } else {
        document.exitFullscreen?.();
      }
    } else if (onOpenLightbox && (activeDrawing.fileUrl || activeDrawing.previewUrl)) {
      onOpenLightbox({
        id: `blueprint-${activeDrawing.id}`,
        url: (activeDrawing.fileUrl || activeDrawing.previewUrl)!,
        title: `${offering.name} — ${activeDrawing.label}`,
        type: "drawing",
      });
    }
  };

  const ArchetypeIcon =
    archetype === "propulsion" ? RotateCw :
    archetype === "sensor" ? Compass :
    archetype === "deck" ? Anchor :
    archetype === "power" ? Zap :
    archetype === "general" ? FileCode :
    Ship;

  const activeCanvasImage =
    activeDrawing.fileUrl ||
    activeDrawing.canvasUrl ||
    activeDrawing.previewUrl ||
    undefined;

  return (
    <div
      ref={viewerContainerRef}
      className={`w-full h-full bg-white text-slate-900 font-sans flex flex-col justify-between select-none overflow-hidden ${className}`}
    >
      {/* 1. TOP HEADER BAR */}
      {isExpanded ? (
        /* Standalone / Expanded Fullscreen View (Screenshot 3 style) */
        <div className="px-4 py-2.5 sm:px-6 sm:py-3 border-b border-slate-200/90 flex items-center justify-between gap-3 bg-white shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (onSwitchToOperationalImagery) onSwitchToOperationalImagery();
              }}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition cursor-pointer shadow-2xs"
            >
              <Camera className="w-3.5 h-3.5 text-slate-500" />
              <span>Operational Imagery ({totalImageryCount})</span>
            </button>

            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-blue-600 text-white font-bold text-xs shadow-xs">
              <Layers className="w-3.5 h-3.5 text-white" />
              <span>Technical Blueprint / Schematics</span>
              <span className="px-1.5 py-0.5 rounded bg-blue-500/40 text-[9.5px] font-mono uppercase font-bold tracking-wider">
                3D CAD
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onToggleExpand && (
              <button
                type="button"
                onClick={onToggleExpand}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition cursor-pointer shadow-2xs"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Dual-Pane View</span>
              </button>
            )}

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-lg border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-900 transition cursor-pointer shadow-2xs"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      ) : (
        /* Top Navigation Header inside Dual-Pane Tab (Screenshot 1 style) */
        <div className="px-4 py-3 border-b border-slate-200/90 flex items-center justify-between gap-3 bg-white shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shrink-0 shadow-2xs">
              <ArchetypeIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 font-mono text-[10px] font-bold text-blue-600 tracking-wider uppercase truncate">
                <span>{categoryBreadcrumb}</span>
              </div>
              <div className="flex items-center gap-2 mt-0.5">
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight truncate">
                  {offering.name}
                </h3>
                <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600 font-mono text-[10.5px] font-bold shrink-0">
                  {scaleBadge}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5 hidden sm:block">
                Layout, plan and section drawings
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-emerald-500 bg-white text-emerald-600 font-mono text-[11px] font-bold uppercase tracking-wider shadow-2xs">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              <span>CERTIFIED DRAWINGS</span>
            </div>

            <button
              type="button"
              onClick={handleFullscreenToggle}
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-600 hover:text-blue-600 transition cursor-pointer shadow-2xs"
              title={isExpanded ? "Tam Ekrandan Çık" : "Tam Ekran Yap"}
              aria-label="Tam Ekran"
            >
              {isExpanded ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      )}

      {/* 2. MAIN BODY: LEFT DRAWING THUMBNAILS + RIGHT CAD VIEWER */}
      <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden divide-y md:divide-y-0 md:divide-x divide-slate-200">
        {/* LEFT DRAWING THUMBNAILS LIST */}
        <div className="w-full md:w-32 lg:w-36 shrink-0 flex flex-col bg-slate-50/50 overflow-hidden">
          <div className="flex-1 overflow-y-auto p-2 space-y-2 scrollbar-thin">
            {drawingList.map((dt) => {
              const isSelected = selectedDrawingType === dt.id;
              const DtIcon = dt.icon;
              return (
                <button
                  key={dt.id}
                  type="button"
                  onClick={() => {
                    setSelectedDrawingType(dt.id);
                    setCurrentPage(1);
                  }}
                  className={`w-full flex flex-col items-start p-2 rounded-xl border text-left transition cursor-pointer ${
                    isSelected
                      ? "border-blue-600 bg-blue-50/70 text-blue-950 shadow-2xs ring-1 ring-blue-500/20"
                      : "border-slate-200/90 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50/80"
                  }`}
                >
                  <div
                    className={`w-full h-14 rounded-lg overflow-hidden flex flex-col items-center justify-center mb-1.5 p-0.5 ${
                      dt.previewUrl
                        ? "bg-white border border-slate-200/80"
                        : "bg-slate-100/70 border border-dashed border-slate-300/80 text-slate-400"
                    }`}
                  >
                    {dt.previewUrl ? (
                      <img
                        src={dt.previewUrl}
                        alt={dt.label}
                        className="w-full h-full object-contain"
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = "none";
                        }}
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center gap-0.5 text-slate-400">
                        <DtIcon className="w-4 h-4 stroke-[1.5] text-slate-400" />
                        <span className="text-[9px] font-mono text-slate-400 font-medium">Empty</span>
                      </div>
                    )}
                  </div>
                  <div className="w-full min-w-0">
                    <h5
                      className={`text-[11.5px] leading-tight truncate ${
                        isSelected ? "font-bold text-blue-950" : "font-semibold text-slate-800"
                      }`}
                    >
                      {dt.label}
                    </h5>
                    <p className="text-[10px] text-slate-400 font-mono mt-0.5 truncate">
                      {dt.fileUrl ? `${dt.pages} ${dt.pages > 1 ? "pages" : "page"}` : "Not uploaded"}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* CENTER CAD VIEWER CONTAINER */}
        <div className="flex-1 flex flex-col bg-white overflow-hidden p-3 sm:p-4">
          <div className="flex-1 relative rounded-xl border border-slate-200 bg-white shadow-2xs overflow-hidden flex flex-col items-center justify-center min-h-[260px]">
            <div
              className="absolute inset-0 pointer-events-none opacity-40"
              style={{
                backgroundImage: `
                  linear-gradient(to right, #f1f5f9 1px, transparent 1px),
                  linear-gradient(to bottom, #f1f5f9 1px, transparent 1px),
                  linear-gradient(to right, #e2e8f0 1px, transparent 1px),
                  linear-gradient(to bottom, #e2e8f0 1px, transparent 1px)
                `,
                backgroundSize: "20px 20px, 20px 20px, 100px 100px, 100px 100px",
              }}
            />



            <div
              className={`w-full h-full flex items-center justify-center p-3 relative z-10 overflow-auto scrollbar-thin ${
                zoomLevel > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-default"
              }`}
            >
              {/* Drawing Schematic / Model View */}
              {activeCanvasImage ? (
                <div className="flex items-center justify-center p-2 min-w-full min-h-full">
                  <img
                    src={activeCanvasImage}
                    alt={activeDrawing.label}
                    style={{
                      transform: `scale(${zoomLevel})`,
                      transformOrigin: "center center",
                      transition: "transform 0.15s cubic-bezier(0.4, 0, 0.2, 1)",
                    }}
                    className="max-h-[380px] w-auto max-w-full object-contain drop-shadow-xs select-none"
                    draggable={false}
                  />
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center text-center p-6 sm:p-8 max-w-md select-none">
                  <div className="w-14 h-14 rounded-2xl bg-slate-100/80 border border-dashed border-slate-300 flex items-center justify-center text-slate-400 mb-3 shadow-2xs">
                    <activeDrawing.icon className="w-6 h-6 stroke-[1.5] text-slate-400" />
                  </div>
                  <h4 className="text-sm font-bold text-slate-800 tracking-tight uppercase">
                    {activeDrawing.label}
                  </h4>
                  <p className="text-xs text-slate-400 mt-1 max-w-xs leading-relaxed">
                    No technical drawing uploaded for this view yet.
                  </p>
                  <div className="inline-flex items-center gap-1.5 mt-3 px-2.5 py-1 rounded-md bg-slate-50 border border-slate-200 text-slate-400 font-mono text-[10.5px]">
                    <Layers className="w-3 h-3 text-slate-400" />
                    <span>Status: Drawing Empty</span>
                  </div>
                </div>
              )}
            </div>

            <div className="w-full px-4 py-2 bg-white/95 border-t border-slate-100 flex items-center justify-between text-xs font-mono text-slate-600 relative z-20">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!activeDrawing.fileUrl || currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="w-6 h-6 rounded border border-slate-200 hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none flex items-center justify-center text-slate-600 transition cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span>
                  {activeDrawing.fileUrl ? `Page ${currentPage} of ${activeDrawing.pages}` : "No pages"}
                </span>
                <button
                  type="button"
                  disabled={!activeDrawing.fileUrl || currentPage >= activeDrawing.pages}
                  onClick={() => setCurrentPage((p) => Math.min(activeDrawing.pages, p + 1))}
                  className="w-6 h-6 rounded border border-slate-200 hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none flex items-center justify-center text-slate-600 transition cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-3 text-[11px]">
                {/* Zoom Controls with + and - buttons */}
                <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5 shadow-2xs">
                  <button
                    type="button"
                    disabled={!activeCanvasImage || zoomLevel <= 0.5}
                    onClick={() => setZoomLevel((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                    className="p-1 rounded hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none text-slate-600 hover:text-blue-600 transition cursor-pointer"
                    title="Uzaklaştır (-)"
                    aria-label="Zoom out"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    disabled={!activeCanvasImage}
                    onClick={() => setZoomLevel(1)}
                    className="px-2 py-0.5 text-[11px] font-mono font-bold text-slate-700 hover:text-blue-600 hover:bg-slate-50 rounded transition cursor-pointer"
                    title="Zoom'u Sıfırla (%100)"
                  >
                    {Math.round(zoomLevel * 100)}%
                  </button>

                  <button
                    type="button"
                    disabled={!activeCanvasImage || zoomLevel >= 4}
                    onClick={() => setZoomLevel((z) => Math.min(4, Number((z + 0.25).toFixed(2))))}
                    className="p-1 rounded hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none text-slate-600 hover:text-blue-600 transition cursor-pointer"
                    title="Yakınlaştır (+)"
                    aria-label="Zoom in"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={!activeDrawing.fileUrl}
                  onClick={handleDownload}
                  className="inline-flex items-center gap-1 text-slate-600 hover:text-blue-600 disabled:opacity-30 disabled:pointer-events-none transition cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
              </div>
            </div>
          </div>

          <div className="p-3 bg-white rounded-xl border border-slate-200/90 flex items-center justify-between gap-3 shadow-2xs shrink-0 mt-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 shrink-0">
                <FileText className="w-4.5 h-4.5 text-slate-600" />
              </div>
              <div className="min-w-0">
                <h5 className="font-bold text-xs text-slate-900 truncate">
                  {activeDrawing.fileUrl ? activeDrawing.fileName : `${activeDrawing.label} (No document attached)`}
                </h5>
                <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                  {activeDrawing.fileUrl
                    ? `${activeDrawing.format} · ${activeDrawing.fileSize} · ${activeDrawing.pages} ${activeDrawing.pages > 1 ? "pages" : "page"}`
                    : "Technical drawing not uploaded"}
                </p>
              </div>
            </div>

            {activeDrawing.fileUrl ? (
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition shadow-2xs cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-slate-600" />
                <span>Download</span>
              </button>
            ) : (
              <span className="text-[11px] font-medium text-slate-400 px-3 py-1 bg-slate-50 border border-slate-200 rounded-lg">
                Not Available
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 3. ENGINEERING SPECIFICATIONS STRIP */}
      <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-4 overflow-x-auto text-[11px] font-mono text-slate-500 whitespace-nowrap scrollbar-thin shrink-0">
        <div className="flex items-center gap-4">
          <div>
            <span>LOA: </span>
            <strong className="text-slate-900">{specs.length || "18.88 m"}</strong>
          </div>
          <div>
            <span>LBP: </span>
            <strong className="text-slate-900">{specs.lbp || "139.20 m"}</strong>
          </div>
          <div>
            <span>BEAM (B): </span>
            <strong className="text-slate-900">{specs.width || "4.95 m"}</strong>
          </div>
          <div>
            <span>DEPTH (D): </span>
            <strong className="text-slate-900">{specs.depth || "11.80 m"}</strong>
          </div>
          <div>
            <span>DRAFT (T): </span>
            <strong className="text-slate-900">{specs.draft || "1.37 m"}</strong>
          </div>
          <div>
            <span>DWT: </span>
            <strong className="text-slate-900">{specs.deadweight || "14,500 DNT"}</strong>
          </div>
          <div>
            <span>POWER: </span>
            <strong className="text-slate-900">{specs.power || "2 x MAN R6 D2876LE423 (800 hp each)"}</strong>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="text-slate-600 font-bold">{dwgNumber}</span>
          <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-bold text-[10.5px]">
            {approvalClass}
          </span>
        </div>
      </div>

      {/* 4. BOTTOM THUMBNAIL CAROUSEL */}
      <div className="p-3 bg-white border-t border-slate-200 flex items-center gap-2.5 overflow-x-auto scrollbar-thin shrink-0">
        {allMediaItems.slice(0, 5).map((m, idx) => (
          <button
            key={m.id || idx}
            type="button"
            onClick={() => {
              if (onSwitchToOperationalImagery) onSwitchToOperationalImagery();
              if (onOpenLightbox) onOpenLightbox(m);
            }}
            className="w-20 h-14 rounded-lg overflow-hidden border border-slate-200 hover:border-slate-400 transition shrink-0 relative group cursor-pointer bg-slate-900"
            title={m.title || `Operational View ${idx + 1}`}
          >
            <img
              src={m.url}
              alt={m.title || "Vessel View"}
              className="w-full h-full object-cover group-hover:scale-105 transition"
            />
          </button>
        ))}

        {drawingList.map((dt) => {
          const isSelected = selectedDrawingType === dt.id;
          return (
            <button
              key={dt.id}
              type="button"
              onClick={() => {
                setSelectedDrawingType(dt.id);
                setCurrentPage(1);
              }}
              className={`w-20 h-14 rounded-lg overflow-hidden border transition shrink-0 relative group cursor-pointer bg-slate-50 flex flex-col justify-between p-1 ${
                isSelected
                  ? "border-blue-600 ring-2 ring-blue-400/50 shadow-xs"
                  : "border-slate-200 hover:border-slate-300"
              }`}
              title={dt.label}
            >
              <div className="flex-1 flex items-center justify-center overflow-hidden">
                {dt.previewUrl ? (
                  <img
                    src={dt.previewUrl}
                    alt={dt.label}
                    className="max-h-8 w-auto object-contain"
                  />
                ) : (
                  <Box className="w-5 h-5 text-slate-400" />
                )}
              </div>

              <div className="w-full py-0.5 rounded bg-blue-600 text-white font-mono text-[8.5px] font-bold text-center uppercase tracking-wider flex items-center justify-center gap-1">
                <Layers className="w-2.5 h-2.5" />
                <span>CAD</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------------------
// ARCHETYPE 1: MARINE PROPULSION AZIMUTH THRUSTER & POD 3D CAD MODEL
// ----------------------------------------------------------------------------------
function PropulsionAzimuthThruster3DModel({
  specs,
  activeCompId,
  onSelectComp,
  viewMode,
}: {
  specs: ReturnType<typeof extractKeySpecs>;
  activeCompId: string;
  onSelectComp: (id: string) => void;
  viewMode: VesselBlueprintViewMode;
}) {
  return (
    <g transform="translate(480, 230)">
      {/* Slewing Well Flange / Hull Mounting Plate */}
      <g onClick={() => onSelectComp("steerdrive")} className="cursor-pointer">
        <rect x="-180" y="-170" width="360" height="24" rx="4" fill={activeCompId === "steerdrive" ? "#93c5fd" : "#cbd5e1"} stroke="#0f172a" strokeWidth="2.5" />
        <line x1="-160" y1="-170" x2="-160" y2="-146" stroke="#0f172a" strokeWidth="2" strokeDasharray="3 3" />
        <line x1="160" y1="-170" x2="160" y2="-146" stroke="#0f172a" strokeWidth="2" strokeDasharray="3 3" />
        <text x="0" y="-154" textAnchor="middle" fill="#1e3a8a" fontSize="9" fontWeight="bold">
          360° SLEWING BEARING & HULL WELL FLANGE (WELL Ø = {specs.diameter || "2,800 mm"})
        </text>
      </g>

      {/* Upper Motor / Drive Head */}
      <g onClick={() => onSelectComp("upperdrive")} className="cursor-pointer">
        <rect x="-100" y="-230" width="200" height="60" rx="6" fill={activeCompId === "upperdrive" ? "#a7f3d0" : "#e2e8f0"} stroke="#0f172a" strokeWidth="2" />
        <line x1="-80" y1="-230" x2="-80" y2="-170" stroke="#94a3b8" strokeWidth="1.5" />
        <line x1="-60" y1="-230" x2="-60" y2="-170" stroke="#94a3b8" strokeWidth="1.5" />
        <line x1="60" y1="-230" x2="60" y2="-170" stroke="#94a3b8" strokeWidth="1.5" />
        <line x1="80" y1="-230" x2="80" y2="-170" stroke="#94a3b8" strokeWidth="1.5" />
        <text x="0" y="-196" textAnchor="middle" fill="#065f46" fontSize="9" fontWeight="bold">
          PM MOTOR DRIVE [{specs.power}]
        </text>
      </g>

      {/* Vertical Steering Strut / Column */}
      <g onClick={() => onSelectComp("lowergearbox")} className="cursor-pointer">
        <polygon
          points="-65,-146 65,-146 50,40 -50,40"
          fill={activeCompId === "lowergearbox" ? "#bfdbfe" : "#f1f5f9"}
          stroke="#0f172a"
          strokeWidth="2.5"
        />
        {/* Internal Vertical Drive Shaft */}
        <line x1="0" y1="-146" x2="0" y2="40" stroke="#0284c7" strokeWidth="3" strokeDasharray="6 3" />
        <text x="12" y="-50" fill="#0369a1" fontSize="8" fontWeight="bold">VERTICAL SHAFT LINE</text>
      </g>

      {/* Underwater Pod Torpedo Housing */}
      <g onClick={() => onSelectComp("lowergearbox")} className="cursor-pointer">
        <path
          d="M -160 40 Q -170 80 -120 90 L 140 90 Q 210 90 230 65 Q 210 40 140 40 Z"
          fill={activeCompId === "lowergearbox" ? "#60a5fa" : "#e2e8f0"}
          stroke="#0f172a"
          strokeWidth="2.5"
        />
        <circle cx="-30" cy="65" r="22" fill="#94a3b8" stroke="#0f172a" strokeWidth="2" />
        <text x="-30" y="69" textAnchor="middle" fill="#0f172a" fontSize="8" fontWeight="bold">BEVEL GEAR</text>
      </g>

      {/* Kort Accelerating Nozzle Duct */}
      <g onClick={() => onSelectComp("nozzle")} className="cursor-pointer">
        {/* Upper Nozzle Foil Profile */}
        <path
          d="M -230 -40 Q -240 -30 -220 -20 L -80 -10 Q -60 -15 -70 -35 Q -150 -50 -230 -40 Z"
          fill={activeCompId === "nozzle" ? "#fed7aa" : "#fed7aa"}
          stroke="#0f172a"
          strokeWidth="2"
        />
        {/* Lower Nozzle Foil Profile */}
        <path
          d="M -230 170 Q -240 160 -220 150 L -80 140 Q -60 145 -70 165 Q -150 180 -230 170 Z"
          fill={activeCompId === "nozzle" ? "#fed7aa" : "#fed7aa"}
          stroke="#0f172a"
          strokeWidth="2"
        />
        {/* Nozzle Outer Contour Ring */}
        <line x1="-155" y1="-30" x2="-155" y2="160" stroke="#ea580c" strokeWidth="1.5" strokeDasharray="4 4" />
        <text x="-245" y="65" textAnchor="end" fill="#c2410c" fontSize="9" fontWeight="bold">
          KORT NOZZLE DUCT
        </text>
      </g>

      {/* 4-Blade Controllable Pitch Propeller */}
      <g onClick={() => onSelectComp("propeller")} className="cursor-pointer">
        {/* Propeller Hub */}
        <polygon points="-160,45 -200,50 -215,65 -200,80 -160,85" fill="#334155" stroke="#0f172a" strokeWidth="2" />
        {/* Upper Blade */}
        <path
          d="M -180 48 Q -210 -10 -150 -15 Q -140 25 -165 48 Z"
          fill={activeCompId === "propeller" ? "#fde047" : "#fef08a"}
          stroke="#0f172a"
          strokeWidth="2"
        />
        {/* Lower Blade */}
        <path
          d="M -180 82 Q -210 140 -150 145 Q -140 105 -165 82 Z"
          fill={activeCompId === "propeller" ? "#fde047" : "#fef08a"}
          stroke="#0f172a"
          strokeWidth="2"
        />
        <text x="-165" y="115" textAnchor="middle" fill="#854d0e" fontSize="8" fontWeight="bold">CPP BLADE</text>
      </g>

      {/* Dimension Callouts */}
      <g>
        {/* Diameter Callout */}
        <line x1="-270" y1="-20" x2="-270" y2="150" stroke="#2563eb" strokeWidth="1.5" markerStart="url(#dimArrow)" markerEnd="url(#dimArrow)" />
        <text x="-280" y="68" textAnchor="end" fill="#1d4ed8" fontSize="9" fontWeight="bold">
          Ø = {specs.diameter}
        </text>
        {/* Total Height Callout */}
        <line x1="270" y1="-230" x2="270" y2="90" stroke="#2563eb" strokeWidth="1.5" markerStart="url(#dimArrow)" markerEnd="url(#dimArrow)" />
        <text x="280" y="-70" fill="#1d4ed8" fontSize="9" fontWeight="bold">
          HEIGHT = {specs.depth}
        </text>
      </g>
    </g>
  );
}

// ----------------------------------------------------------------------------------
// ARCHETYPE 2: SUBSEA ACOUSTIC SENSOR & SONAR TRANSDUCER 3D CAD MODEL
// ----------------------------------------------------------------------------------
function SubseaAcousticSensor3DModel({
  specs,
  activeCompId,
  onSelectComp,
  viewMode,
}: {
  specs: ReturnType<typeof extractKeySpecs>;
  activeCompId: string;
  onSelectComp: (id: string) => void;
  viewMode: VesselBlueprintViewMode;
}) {
  return (
    <g transform="translate(480, 240)">
      {/* Acoustic Transmission Fan Cone */}
      <polygon
        points="140,-50 360,-150 360,150 140,50"
        fill="#e0f2fe"
        fillOpacity="0.4"
        stroke="#0284c7"
        strokeWidth="1.5"
        strokeDasharray="6 4"
      />
      <text x="320" y="0" textAnchor="middle" fill="#0284c7" fontSize="9" fontWeight="bold">
        ACOUSTIC BEAM APERTURE ({specs.power || "WIDEBAND"})
      </text>

      {/* Titanium Pressure Vessel Canister */}
      <g onClick={() => onSelectComp("pressurehull")} className="cursor-pointer">
        <rect x="-180" y="-60" width="300" height="120" rx="8" fill={activeCompId === "pressurehull" ? "#bae6fd" : "#f1f5f9"} stroke="#0f172a" strokeWidth="2.5" />
        <line x1="-160" y1="-60" x2="-160" y2="60" stroke="#64748b" strokeWidth="1.5" strokeDasharray="3 3" />
        <line x1="100" y1="-60" x2="100" y2="60" stroke="#64748b" strokeWidth="1.5" strokeDasharray="3 3" />
        <text x="-40" y="38" fill="#334155" fontSize="8" fontWeight="bold">
          TITANIUM HOUSING (DEPTH: {specs.draft || "6,000 m"})
        </text>
      </g>

      {/* Internal DSP Card Cage */}
      <g onClick={() => onSelectComp("dspcore")} className="cursor-pointer">
        <rect x="-130" y="-40" width="160" height="60" rx="4" fill={activeCompId === "dspcore" ? "#a7f3d0" : "#dcfce7"} stroke="#059669" strokeWidth="1.5" />
        {[ -110, -85, -60, -35, -10, 15 ].map((cx) => (
          <line key={cx} x1={cx} y1="-35" x2={cx} y2="15" stroke="#059669" strokeWidth="2" />
        ))}
        <text x="-50" y="-8" textAnchor="middle" fill="#065f46" fontSize="8" fontWeight="bold">
          24-BIT DSP CORE & FPGA
        </text>
      </g>

      {/* Transducer Array Piezoceramic Face */}
      <g onClick={() => onSelectComp("transducer")} className="cursor-pointer">
        <rect x="120" y="-55" width="25" height="110" rx="4" fill={activeCompId === "transducer" ? "#fde047" : "#fef08a"} stroke="#0f172a" strokeWidth="2" />
        <text x="133" y="4" textAnchor="middle" transform="rotate(-90 133 4)" fill="#854d0e" fontSize="7.5" fontWeight="bold">
          TRANSDUCER ARRAY MATRIX
        </text>
      </g>

      {/* Subsea Wet-Mate Bulkhead Connector */}
      <g onClick={() => onSelectComp("connector")} className="cursor-pointer">
        <rect x="-220" y="-20" width="40" height="40" rx="3" fill={activeCompId === "connector" ? "#cbd5e1" : "#94a3b8"} stroke="#0f172a" strokeWidth="2" />
        <rect x="-245" y="-12" width="25" height="24" rx="2" fill="#0f172a" />
        <path d="M -245 0 Q -280 0 -300 40" stroke="#0f172a" strokeWidth="5" fill="none" />
        <text x="-215" y="-28" textAnchor="middle" fill="#475569" fontSize="8" fontWeight="bold">
          WET-MATE CONNECTOR
        </text>
      </g>

      {/* Dimensions Callouts */}
      <g>
        <line x1="-180" y1="-80" x2="145" y2="-80" stroke="#2563eb" strokeWidth="1.5" markerStart="url(#dimArrow)" markerEnd="url(#dimArrow)" />
        <text x="-20" y="-88" textAnchor="middle" fill="#1d4ed8" fontSize="9" fontWeight="bold">
          LENGTH = {specs.length}
        </text>
        <line x1="170" y1="-55" x2="170" y2="55" stroke="#2563eb" strokeWidth="1.5" markerStart="url(#dimArrow)" markerEnd="url(#dimArrow)" />
        <text x="180" y="4" fill="#1d4ed8" fontSize="9" fontWeight="bold">
          Ø = {specs.diameter}
        </text>
      </g>
    </g>
  );
}

// ----------------------------------------------------------------------------------
// ARCHETYPE 3: DECK MACHINERY HEAVY MOORING WINCH & CRANE 3D CAD MODEL
// ----------------------------------------------------------------------------------
function DeckMachineryWinch3DModel({
  specs,
  activeCompId,
  onSelectComp,
  viewMode,
}: {
  specs: ReturnType<typeof extractKeySpecs>;
  activeCompId: string;
  onSelectComp: (id: string) => void;
  viewMode: VesselBlueprintViewMode;
}) {
  return (
    <g transform="translate(490, 240)">
      {/* Foundation Bedplate */}
      <g onClick={() => onSelectComp("foundation")} className="cursor-pointer">
        <rect x="-240" y="100" width="480" height="28" rx="3" fill={activeCompId === "foundation" ? "#93c5fd" : "#cbd5e1"} stroke="#0f172a" strokeWidth="2.5" />
        {[-220, -150, -80, 80, 150, 220].map((bx) => (
          <circle key={bx} cx={bx} cy="114" r="5" fill="#0f172a" />
        ))}
        <text x="0" y="118" textAnchor="middle" fill="#1e3a8a" fontSize="8.5" fontWeight="bold">
          HEAVY STRUCTURAL FOUNDATION (BOLT PATTERN 10.9)
        </text>
      </g>

      {/* Main Drum Flanges & Barrel */}
      <g onClick={() => onSelectComp("drum")} className="cursor-pointer">
        {/* Left Drum Flange */}
        <ellipse cx="-120" cy="0" rx="26" ry="85" fill={activeCompId === "drum" ? "#60a5fa" : "#94a3b8"} stroke="#0f172a" strokeWidth="2.5" />
        {/* Drum Spool Barrel */}
        <rect x="-120" y="-55" width="220" height="110" fill={activeCompId === "drum" ? "#93c5fd" : "#cbd5e1"} stroke="#0f172a" strokeWidth="2" />
        {/* Grooves & Wire Rope Coils */}
        {[-100, -80, -60, -40, -20, 0, 20, 40, 60, 80].map((wx) => (
          <line key={wx} x1={wx} y1="-55" x2={wx} y2="55" stroke="#334155" strokeWidth="2" />
        ))}
        {/* Right Drum Flange */}
        <ellipse cx="100" cy="0" rx="26" ry="85" fill={activeCompId === "drum" ? "#60a5fa" : "#94a3b8"} stroke="#0f172a" strokeWidth="2.5" />
        <text x="-10" y="4" textAnchor="middle" fill="#0f172a" fontSize="9" fontWeight="bold">
          LEBUS DRUM (PULL: {specs.power || "350 kN"})
        </text>
      </g>

      {/* Fail-Safe Band Brake Assembly */}
      <g onClick={() => onSelectComp("brakeband")} className="cursor-pointer">
        <path
          d="M 90 -90 A 30 90 0 0 1 125 0 A 30 90 0 0 1 90 90"
          stroke={activeCompId === "brakeband" ? "#dc2626" : "#ef4444"}
          strokeWidth="10"
          fill="none"
        />
        <rect x="125" y="30" width="30" height="40" fill="#b91c1c" stroke="#0f172a" strokeWidth="1.5" />
        <text x="140" y="55" textAnchor="middle" fill="white" fontSize="7" fontWeight="bold">BRAKE</text>
      </g>

      {/* Hydraulic Motor & Planetary Gearbox */}
      <g onClick={() => onSelectComp("hydraulicmotor")} className="cursor-pointer">
        <rect x="-210" y="-45" width="80" height="90" rx="6" fill={activeCompId === "hydraulicmotor" ? "#a7f3d0" : "#dcfce7"} stroke="#0f172a" strokeWidth="2" />
        <circle cx="-170" cy="0" r="22" fill="#059669" stroke="#0f172a" strokeWidth="1.5" />
        <text x="-170" y="3" textAnchor="middle" fill="white" fontSize="7.5" fontWeight="bold">GEARBOX</text>
        <text x="-170" y="-55" textAnchor="middle" fill="#065f46" fontSize="8" fontWeight="bold">
          HYD. MOTOR
        </text>
      </g>

      {/* Warping Head / Capstan */}
      <g onClick={() => onSelectComp("drum")} className="cursor-pointer">
        <polygon points="120,-30 180,-45 190,-40 185,40 180,45 120,30" fill="#64748b" stroke="#0f172a" strokeWidth="2" />
        <text x="155" y="3" textAnchor="middle" fill="white" fontSize="7" fontWeight="bold">WARPING</text>
      </g>

      {/* Dimension Callouts */}
      <g>
        <line x1="-120" y1="-105" x2="100" y2="-105" stroke="#2563eb" strokeWidth="1.5" markerStart="url(#dimArrow)" markerEnd="url(#dimArrow)" />
        <text x="-10" y="-112" textAnchor="middle" fill="#1d4ed8" fontSize="9" fontWeight="bold">
          DRUM WIDTH = {specs.width}
        </text>
        <line x1="210" y1="-85" x2="210" y2="85" stroke="#2563eb" strokeWidth="1.5" markerStart="url(#dimArrow)" markerEnd="url(#dimArrow)" />
        <text x="220" y="4" fill="#1d4ed8" fontSize="9" fontWeight="bold">
          FLANGE Ø = {specs.diameter}
        </text>
      </g>
    </g>
  );
}

// ----------------------------------------------------------------------------------
// ARCHETYPE 4: MARINE POWER PLANT & DUAL-FUEL GENSET 3D CAD MODEL
// ----------------------------------------------------------------------------------
function MarinePowerPlant3DModel({
  specs,
  activeCompId,
  onSelectComp,
  viewMode,
}: {
  specs: ReturnType<typeof extractKeySpecs>;
  activeCompId: string;
  onSelectComp: (id: string) => void;
  viewMode: VesselBlueprintViewMode;
}) {
  return (
    <g transform="translate(480, 240)">
      {/* Resilient Skid Foundation */}
      <g onClick={() => onSelectComp("skidmount")} className="cursor-pointer">
        <rect x="-300" y="90" width="600" height="28" rx="4" fill={activeCompId === "skidmount" ? "#93c5fd" : "#cbd5e1"} stroke="#0f172a" strokeWidth="2.5" />
        {[-260, -170, -80, 20, 120, 210].map((mx) => (
          <rect key={mx} x={mx} y="118" width="35" height="14" rx="2" fill="#334155" />
        ))}
        <text x="0" y="108" textAnchor="middle" fill="#1e3a8a" fontSize="8.5" fontWeight="bold">
          COMMON STRUCTURAL BEDPLATE & DNV SILENT-E ANTI-VIBRATION MOUNTS
        </text>
      </g>

      {/* Engine Crankcase & Cylinder Block */}
      <g onClick={() => onSelectComp("engineblock")} className="cursor-pointer">
        <rect x="-140" y="-30" width="220" height="120" rx="6" fill={activeCompId === "engineblock" ? "#fed7aa" : "#fed7aa"} stroke="#0f172a" strokeWidth="2.5" />
        {/* Individual Cylinder Heads */}
        {[-120, -80, -40, 0, 40].map((cx, idx) => (
          <g key={cx}>
            <rect x={cx} y="-75" width="30" height="45" rx="3" fill="#ea580c" stroke="#0f172a" strokeWidth="1.5" />
            <circle cx={cx + 15} cy="-52" r="5" fill="#fef08a" />
            <text x={cx + 15} y="-82" textAnchor="middle" fill="#9a3412" fontSize="7" fontWeight="bold">CYL {idx + 1}</text>
          </g>
        ))}
        <text x="-30" y="40" textAnchor="middle" fill="#7c2d12" fontSize="9" fontWeight="bold">
          MEDIUM-SPEED DUAL-FUEL ENGINE [{specs.power}]
        </text>
      </g>

      {/* Turbocharger & Intercooler Unit */}
      <g onClick={() => onSelectComp("turbocharger")} className="cursor-pointer">
        <circle cx="115" cy="-45" r="32" fill={activeCompId === "turbocharger" ? "#60a5fa" : "#93c5fd"} stroke="#0f172a" strokeWidth="2" />
        <path d="M 115 -45 L 140 -25 L 135 -65 Z" fill="#1e40af" />
        <rect x="85" y="-12" width="60" height="40" rx="3" fill="#bfdbfe" stroke="#0f172a" strokeWidth="1.5" />
        <text x="115" y="12" textAnchor="middle" fill="#1e3a8a" fontSize="7" fontWeight="bold">INTERCOOLER</text>
        <text x="115" y="-85" textAnchor="middle" fill="#1e40af" fontSize="8" fontWeight="bold">TURBOCHARGER</text>
      </g>

      {/* Direct-Coupled Synchronous Marine Alternator */}
      <g onClick={() => onSelectComp("alternator")} className="cursor-pointer">
        <rect x="-290" y="-45" width="140" height="135" rx="8" fill={activeCompId === "alternator" ? "#a7f3d0" : "#dcfce7"} stroke="#0f172a" strokeWidth="2.5" />
        <circle cx="-220" cy="22" r="35" fill="#059669" stroke="#0f172a" strokeWidth="2" />
        <text x="-220" y="26" textAnchor="middle" fill="white" fontSize="8" fontWeight="bold">STATOR</text>
        {/* Terminal Box */}
        <rect x="-260" y="-70" width="80" height="25" fill="#065f46" stroke="#0f172a" strokeWidth="1.5" />
        <text x="-220" y="-53" textAnchor="middle" fill="white" fontSize="7.5" fontWeight="bold">TERMINAL BOX</text>
        <text x="-220" y="76" textAnchor="middle" fill="#065f46" fontSize="8" fontWeight="bold">
          BRUSHLESS ALTERNATOR
        </text>
      </g>

      {/* Dimension Callouts */}
      <g>
        <line x1="-290" y1="-95" x2="160" y2="-95" stroke="#2563eb" strokeWidth="1.5" markerStart="url(#dimArrow)" markerEnd="url(#dimArrow)" />
        <text x="-65" y="-103" textAnchor="middle" fill="#1d4ed8" fontSize="9" fontWeight="bold">
          OVERALL LENGTH = {specs.length}
        </text>
        <line x1="200" y1="-80" x2="200" y2="120" stroke="#2563eb" strokeWidth="1.5" markerStart="url(#dimArrow)" markerEnd="url(#dimArrow)" />
        <text x="210" y="20" fill="#1d4ed8" fontSize="9" fontWeight="bold">
          HEIGHT = {specs.depth}
        </text>
      </g>
    </g>
  );
}

// ----------------------------------------------------------------------------------
// ARCHETYPE 5: GENERAL MARINE EQUIPMENT CAD SCHEMATIC
// ----------------------------------------------------------------------------------
function GeneralMarineCADSchematic({
  specs,
  activeCompId,
  onSelectComp,
  viewMode,
}: {
  specs: ReturnType<typeof extractKeySpecs>;
  activeCompId: string;
  onSelectComp: (id: string) => void;
  viewMode: VesselBlueprintViewMode;
}) {
  return (
    <g transform="translate(500, 240)">
      <g onClick={() => onSelectComp("enclosure")} className="cursor-pointer">
        <rect x="-220" y="-90" width="440" height="180" rx="8" fill={activeCompId === "enclosure" ? "#bae6fd" : "#f8fafc"} stroke="#0f172a" strokeWidth="2.5" />
        <rect x="-200" y="-70" width="400" height="140" rx="4" fill="none" stroke="#64748b" strokeWidth="1" strokeDasharray="4 4" />
        <text x="0" y="-45" textAnchor="middle" fill="#1e3a8a" fontSize="10" fontWeight="bold">
          MODULAR MARINE GRADE ENCLOSURE [IP67 / A60 RATED]
        </text>
      </g>
      <g onClick={() => onSelectComp("internals")} className="cursor-pointer">
        <rect x="-140" y="-20" width="280" height="70" rx="6" fill={activeCompId === "internals" ? "#a7f3d0" : "#e2e8f0"} stroke="#0f172a" strokeWidth="2" />
        <circle cx="-80" cy="15" r="18" fill="#3b82f6" stroke="#0f172a" strokeWidth="1.5" />
        <circle cx="80" cy="15" r="18" fill="#10b981" stroke="#0f172a" strokeWidth="1.5" />
        <line x1="-62" y1="15" x2="62" y2="15" stroke="#0f172a" strokeWidth="2" />
        <text x="0" y="20" textAnchor="middle" fill="#0f172a" fontSize="9" fontWeight="bold">
          INTEGRATED CORE PROCESS ASSEMBLY
        </text>
      </g>
      <g>
        <line x1="-220" y1="-115" x2="220" y2="-115" stroke="#2563eb" strokeWidth="1.5" markerStart="url(#dimArrow)" markerEnd="url(#dimArrow)" />
        <text x="0" y="-123" textAnchor="middle" fill="#1d4ed8" fontSize="9" fontWeight="bold">
          LENGTH = {specs.length}
        </text>
        <line x1="240" y1="-90" x2="240" y2="90" stroke="#2563eb" strokeWidth="1.5" markerStart="url(#dimArrow)" markerEnd="url(#dimArrow)" />
        <text x="250" y="4" fill="#1d4ed8" fontSize="9" fontWeight="bold">
          HEIGHT = {specs.depth}
        </text>
      </g>
    </g>
  );
}

// ----------------------------------------------------------------------------------
// VIEW 1: COMPLETE INBOARD CUTAWAY GENERAL ARRANGEMENT (GA)
// Showing ALL internal compartments: Forepeak -> Bow Thruster -> Holds -> Engine Room -> Steering -> Superstructure
// ----------------------------------------------------------------------------------
function VesselInboardCutawayGA({
  specs,
  activeCompId,
  onSelectComp,
}: {
  specs: ReturnType<typeof extractKeySpecs>;
  activeCompId: string;
  onSelectComp: (id: string) => void;
}) {
  return (
    <g transform="translate(60, 210)">
      {/* 1. Base Reference Lines & Frame Stations */}
      {/* Baseline (BL) */}
      <line x1="20" y1="120" x2="880" y2="120" stroke="#0284c7" strokeWidth="1" strokeDasharray="14 4 4 4" />
      <text x="30" y="132" fill="#0284c7" fontSize="8" fontWeight="bold">BASELINE (BL)</text>

      {/* Design Waterline (DWL) */}
      <line x1="10" y1="45" x2="900" y2="45" stroke="#0284c7" strokeWidth="1.5" strokeDasharray="16 4 4 4" />
      <text x="25" y="40" fill="#0284c7" fontSize="9" fontWeight="bold">DESIGN WATERLINE (DWL - T = {specs.draft})</text>

      {/* Frame Stations Markings (FR 0 to FR 130) */}
      {[0, 20, 40, 60, 80, 100, 120].map((fr, idx) => {
        const xPos = 90 + fr * 6;
        return (
          <g key={fr}>
            <line x1={xPos} y1="120" x2={xPos} y2="126" stroke="#64748b" strokeWidth="1" />
            <text x={xPos} y="136" textAnchor="middle" fill="#64748b" fontSize="8">
              FR {fr}
            </text>
          </g>
        );
      })}

      {/* Aft Perpendicular (AP) & Forward Perpendicular (FP) */}
      <line x1="90" y1="-140" x2="90" y2="125" stroke="#94a3b8" strokeWidth="1" strokeDasharray="4 4" />
      <text x="85" y="-145" textAnchor="end" fill="#64748b" fontSize="9" fontWeight="bold">AP (FR 0)</text>
      <line x1="810" y1="-140" x2="810" y2="125" stroke="#94a3b8" strokeWidth="1" strokeDasharray="4 4" />
      <text x="815" y="-145" fill="#64748b" fontSize="9" fontWeight="bold">FP (FR 120)</text>

      {/* 2. Outer Hull Profile Line (Cutaway Shell) */}
      <path
        d="M 50 20 L 70 85 Q 90 120 160 120 L 780 120 Q 820 120 850 90 Q 875 65 860 45 Q 840 25 820 20 L 810 -30 L 860 -30 L 850 -45 L 750 -45 L 750 -20 L 250 -20 L 250 20 Z"
        fill="#f8fafc"
        stroke="#0f172a"
        strokeWidth="2.5"
      />

      {/* Bulbous Bow (Forefoot) */}
      <g
        className="cursor-pointer"
        onClick={() => onSelectComp("forepeak")}
      >
        <path
          d="M 810 120 Q 850 120 870 95 Q 880 75 865 55 Q 850 35 820 20"
          fill={activeCompId === "forepeak" ? "#bae6fd" : "#e0f2fe"}
          stroke="#0f172a"
          strokeWidth="2"
        />
        <text x="840" y="85" fill="#0369a1" fontSize="8" fontWeight="bold">BULB</text>
      </g>

      {/* 3. Double Bottom Ballast & Fuel Tanks (Continuous along keel) */}
      <g>
        <rect x="180" y="96" width="600" height="24" fill="url(#tankGrad)" stroke="#0f172a" strokeWidth="1.5" />
        {/* Double bottom floors (ribs) */}
        {[220, 260, 300, 340, 380, 420, 460, 500, 540, 580, 620, 660, 700, 740].map((bx) => (
          <line key={bx} x1={bx} y1="96" x2={bx} y2="120" stroke="#64748b" strokeWidth="1" strokeDasharray="2 2" />
        ))}
        <text x="480" y="112" textAnchor="middle" fill="#0369a1" fontSize="8" fontWeight="bold">
          DOUBLE BOTTOM TANKS (WB / HFO / MDO PIPE TUNNEL)
        </text>
      </g>

      {/* 4. COMPARTMENTS */}

      {/* COMPARTMENT A: Forepeak Tank & Collision Bulkhead */}
      <g
        className="cursor-pointer transition hover:opacity-80"
        onClick={() => onSelectComp("forepeak")}
      >
        {/* Watertight Collision Bulkhead at FR 115 */}
        <line x1="770" y1="-45" x2="770" y2="96" stroke="#0f172a" strokeWidth="3" />
        <path
          d="M 770 0 L 830 0 L 820 96 L 770 96 Z"
          fill={activeCompId === "forepeak" ? "#7dd3fc" : "#e0f2fe"}
          stroke="#0f172a"
          strokeWidth="1.5"
        />
        <text x="795" y="45" textAnchor="middle" fill="#0369a1" fontSize="8" fontWeight="bold">
          FOREPEAK (WB)
        </text>
      </g>

      {/* COMPARTMENT B: Chain Locker & Bosun Store (Forecastle Upper) */}
      <g
        className="cursor-pointer"
        onClick={() => onSelectComp("forecastle")}
      >
        <rect
          x="770"
          y="-45"
          width="75"
          height="45"
          fill={activeCompId === "forecastle" ? "#fef08a" : "#fef9c3"}
          stroke="#0f172a"
          strokeWidth="1.5"
        />
        {/* Chain locker pipe */}
        <line x1="785" y1="-45" x2="805" y2="-10" stroke="#0f172a" strokeWidth="2" />
        <text x="805" y="-28" textAnchor="middle" fill="#854d0e" fontSize="7.5" fontWeight="bold">
          CHAIN LOCKER
        </text>

        {/* Forecastle Deck Windlass on top */}
        <rect x="780" y="-55" width="30" height="10" fill="#cbd5e1" stroke="#0f172a" strokeWidth="1.5" />
        <circle cx="795" cy="-50" r="4" fill="#0f172a" />
        <text x="795" y="-60" textAnchor="middle" fill="#0f172a" fontSize="7.5" fontWeight="bold">WINDLASS</text>
      </g>

      {/* COMPARTMENT C: Bow Thruster Tunnel */}
      <g
        className="cursor-pointer"
        onClick={() => onSelectComp("bowthruster")}
      >
        <ellipse
          cx="740"
          cy="75"
          rx="18"
          ry="18"
          fill={activeCompId === "bowthruster" ? "#38bdf8" : "#93c5fd"}
          stroke="#0f172a"
          strokeWidth="2"
        />
        {/* Thruster 4-blade impeller */}
        <line x1="730" y1="75" x2="750" y2="75" stroke="#0f172a" strokeWidth="2.5" />
        <line x1="740" y1="65" x2="740" y2="85" stroke="#0f172a" strokeWidth="2.5" />
        <text x="740" y="105" textAnchor="middle" fill="#1e40af" fontSize="8" fontWeight="bold">
          BOW THRUSTER (750 kW)
        </text>
      </g>

      {/* COMPARTMENT D: Cargo Hold No. 2 (Forward Hold) */}
      <g
        className="cursor-pointer"
        onClick={() => onSelectComp("cargo1")}
      >
        {/* Bulkhead at FR 85 */}
        <line x1="560" y1="-20" x2="560" y2="96" stroke="#0f172a" strokeWidth="2.5" />
        <rect
          x="560"
          y="-20"
          width="190"
          height="116"
          fill={activeCompId === "cargo1" ? "#f1f5f9" : "url(#cargoGridHatch)"}
          stroke="#0f172a"
          strokeWidth="1.5"
        />
        {/* Hatch Coaming & Cover */}
        <polygon points="570,-20 740,-20 745,-28 565,-28" fill="#e2e8f0" stroke="#0f172a" strokeWidth="1.5" />
        <text x="655" y="35" textAnchor="middle" fill="#334155" fontSize="10" fontWeight="bold">
          CARGO HOLD NO. 2
        </text>
        <text x="655" y="52" textAnchor="middle" fill="#64748b" fontSize="8">
          CAPACITY: 7,800 m³
        </text>
      </g>

      {/* Midships Deck Cargo Crane No. 1 */}
      <g>
        <rect x="545" y="-70" width="16" height="50" fill="#cbd5e1" stroke="#0f172a" strokeWidth="1.5" />
        <circle cx="553" cy="-70" r="10" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.5" />
        {/* Crane Jib Boom Arm */}
        <line x1="553" y1="-70" x2="680" y2="-120" stroke="#0f172a" strokeWidth="3" />
        <line x1="680" y1="-120" x2="680" y2="-40" stroke="#64748b" strokeWidth="1" strokeDasharray="2 2" />
        <text x="553" y="-85" textAnchor="middle" fill="#0f172a" fontSize="7.5" fontWeight="bold">CRANE 35T</text>
      </g>

      {/* COMPARTMENT E: Cargo Hold No. 1 (Aft Hold) */}
      <g
        className="cursor-pointer"
        onClick={() => onSelectComp("cargo1")}
      >
        {/* Bulkhead at FR 50 */}
        <line x1="360" y1="-20" x2="360" y2="96" stroke="#0f172a" strokeWidth="2.5" />
        <rect
          x="360"
          y="-20"
          width="185"
          height="116"
          fill={activeCompId === "cargo1" ? "#f1f5f9" : "url(#cargoGridHatch)"}
          stroke="#0f172a"
          strokeWidth="1.5"
        />
        {/* Hatch Coaming & Cover */}
        <polygon points="370,-20 535,-20 540,-28 365,-28" fill="#e2e8f0" stroke="#0f172a" strokeWidth="1.5" />
        <text x="450" y="35" textAnchor="middle" fill="#334155" fontSize="10" fontWeight="bold">
          CARGO HOLD NO. 1
        </text>
        <text x="450" y="52" textAnchor="middle" fill="#64748b" fontSize="8">
          CAPACITY: 7,400 m³
        </text>
      </g>

      {/* COMPARTMENT F: Main Engine Room (Machinery Space) */}
      <g
        className="cursor-pointer"
        onClick={() => onSelectComp("engineroom")}
      >
        {/* Aft Peak Bulkhead at FR 20 and Forward Engine Room Bulkhead at FR 50 */}
        <line x1="180" y1="-20" x2="180" y2="96" stroke="#0f172a" strokeWidth="2.5" />
        <rect
          x="180"
          y="-20"
          width="180"
          height="116"
          fill={activeCompId === "engineroom" ? "#fed7aa" : "#ffedd5"}
          stroke="#0f172a"
          strokeWidth="2"
        />

        {/* Engine Control Room (ECR) Deck */}
        <rect x="290" y="-15" width="65" height="40" fill="#f8fafc" stroke="#0f172a" strokeWidth="1" />
        <text x="322" y="8" textAnchor="middle" fill="#0f172a" fontSize="7" fontWeight="bold">ECR ROOM</text>

        {/* Main Diesel Engine Block */}
        <rect x="210" y="40" width="75" height="52" rx="3" fill="url(#engineGrad)" stroke="#0f172a" strokeWidth="2" />
        {/* 6 Engine Cylinders */}
        {[215, 227, 239, 251, 263, 275].map((cx) => (
          <rect key={cx} cx={cx} x={cx} y="32" width="8" height="12" fill="#334155" stroke="#0f172a" strokeWidth="1" />
        ))}
        {/* Turbocharger & Exhaust Manifold leading up */}
        <path d="M 285 50 L 305 50 L 305 -90" fill="none" stroke="#dc2626" strokeWidth="3" />
        <text x="247" y="72" textAnchor="middle" fill="white" fontSize="8" fontWeight="bold">
          MAIN DIESEL ({specs.power})
        </text>

        {/* Reduction Gearbox & Shaft Line */}
        <rect x="185" y="65" width="22" height="28" fill="#475569" stroke="#0f172a" strokeWidth="1.5" />
        <line x1="90" y1="82" x2="185" y2="82" stroke="#0f172a" strokeWidth="4" />
        <text x="245" y="108" textAnchor="middle" fill="#c2410c" fontSize="8" fontWeight="bold">
          ENGINE ROOM (IMO TIER-III DUAL FUEL)
        </text>
      </g>

      {/* COMPARTMENT G: Steering Gear & Aft Peak */}
      <g
        className="cursor-pointer"
        onClick={() => onSelectComp("steering")}
      >
        <rect
          x="100"
          y="35"
          width="80"
          height="65"
          fill={activeCompId === "steering" ? "#ddd6fe" : "#ede9fe"}
          stroke="#0f172a"
          strokeWidth="1.5"
        />
        {/* Rudder Stock & Hydraulic Rams */}
        <line x1="120" y1="40" x2="120" y2="120" stroke="#0f172a" strokeWidth="4" />
        <rect x="110" y="48" width="20" height="12" fill="#7c3aed" stroke="#0f172a" strokeWidth="1" />
        <text x="140" y="68" textAnchor="middle" fill="#6d28d9" fontSize="7.5" fontWeight="bold">
          STEERING GEAR
        </text>

        {/* Stern Tube & Propeller */}
        <line x1="90" y1="82" x2="120" y2="82" stroke="#0f172a" strokeWidth="5" />
        {/* Controllable Pitch Propeller (CPP) */}
        <polygon points="85,62 90,82 85,102 75,82" fill="#3b82f6" stroke="#0f172a" strokeWidth="1.5" />
        <circle cx="85" cy="82" r="6" fill="#1e40af" />
        {/* Semi-Balanced Rudder */}
        <polygon points="120,70 120,135 100,135 105,70" fill="#cbd5e1" stroke="#0f172a" strokeWidth="2" />
        <text x="100" y="148" textAnchor="middle" fill="#1e40af" fontSize="8" fontWeight="bold">RUDDER</text>
      </g>

      {/* COMPARTMENT H: Superstructure & Accommodation Decks */}
      <g
        className="cursor-pointer"
        onClick={() => onSelectComp("wheelhouse")}
      >
        {/* Tier 1: Main / Poop Deck (Mess & Galley) */}
        <rect
          x="180"
          y="-60"
          width="150"
          height="40"
          fill={activeCompId === "wheelhouse" ? "#f8fafc" : "#ffffff"}
          stroke="#0f172a"
          strokeWidth="2"
        />
        {/* Port holes */}
        {[200, 220, 240, 260, 280, 300].map((px) => (
          <circle key={px} cx={px} cy="-40" r="3" fill="#0284c7" />
        ))}
        <text x="255" y="-46" textAnchor="middle" fill="#64748b" fontSize="7.5">CREW MESS & GALLEY</text>

        {/* Tier 2: Officer & Crew Cabins */}
        <rect x="200" y="-95" width="130" height="35" fill="#f8fafc" stroke="#0f172a" strokeWidth="2" />
        {[220, 245, 270, 295, 315].map((px) => (
          <rect key={px} x={px} y="-82" width="10" height="10" fill="#bae6fd" stroke="#0f172a" strokeWidth="1" />
        ))}
        <text x="265" y="-86" textAnchor="middle" fill="#64748b" fontSize="7.5">ACCOMMODATION / HOSPITAL</text>

        {/* Lifeboat & Davit */}
        <g>
          <ellipse cx="190" cy="-75" rx="14" ry="7" fill="#ea580c" stroke="#0f172a" strokeWidth="1.5" />
          <line x1="175" y1="-85" x2="190" y2="-75" stroke="#0f172a" strokeWidth="1.5" />
          <line x1="205" y1="-85" x2="190" y2="-75" stroke="#0f172a" strokeWidth="1.5" />
        </g>

        {/* Tier 3: Navigation Bridge / Wheelhouse */}
        <polygon
          points="210,-95 330,-95 345,-125 210,-125"
          fill={activeCompId === "wheelhouse" ? "#bfdbfe" : "#e0f2fe"}
          stroke="#0f172a"
          strokeWidth="2"
        />
        {/* Slanted Bridge Glazing */}
        <polygon points="230,-102 335,-102 342,-120 230,-120" fill="#0284c7" stroke="#0f172a" strokeWidth="1.5" />
        <text x="280" y="-108" textAnchor="middle" fill="white" fontSize="8" fontWeight="bold">
          WHEELHOUSE / IBS
        </text>

        {/* Exhaust Funnel Casing */}
        <polygon points="190,-60 215,-60 215,-130 190,-130" fill="#f1f5f9" stroke="#0f172a" strokeWidth="2" />
        <rect x="195" y="-138" width="15" height="8" fill="#334155" />

        {/* Main Radar & Signal Mast */}
        <line x1="265" y1="-125" x2="265" y2="-185" stroke="#0f172a" strokeWidth="3" />
        {/* Yardarm */}
        <line x1="245" y1="-165" x2="285" y2="-165" stroke="#0f172a" strokeWidth="2" />
        {/* X-Band Radar Scanner */}
        <line x1="250" y1="-185" x2="280" y2="-185" stroke="#2563eb" strokeWidth="3" />
        <circle cx="265" cy="-185" r="3" fill="#0f172a" />
        {/* S-Band Dome */}
        <circle cx="245" cy="-168" r="5" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.5" />
        {/* VSAT Satellite Dome */}
        <ellipse cx="285" cy="-168" rx="6" ry="7" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.5" />
        <text x="265" y="-192" textAnchor="middle" fill="#1e40af" fontSize="7.5" fontWeight="bold">
          NAV RADARS & SATCOM
        </text>
      </g>

      {/* 5. Overall Vessel Dimension Lines */}
      {/* LOA Dimension (Top) */}
      <g>
        <line x1="70" y1="-205" x2="865" y2="-205" stroke="#2563eb" strokeWidth="1.5" markerStart="url(#dimArrow)" markerEnd="url(#dimArrow)" />
        <line x1="70" y1="-205" x2="70" y2="20" stroke="#93c5fd" strokeWidth="1" strokeDasharray="3 3" />
        <line x1="865" y1="-205" x2="865" y2="45" stroke="#93c5fd" strokeWidth="1" strokeDasharray="3 3" />
        <text x="465" y="-212" textAnchor="middle" fill="#1e40af" fontSize="11" fontWeight="bold">
          LENGTH OVERALL (LOA) = {specs.length}
        </text>
      </g>

      {/* LBP Dimension (Bottom) */}
      <g>
        <line x1="90" y1="150" x2="810" y2="150" stroke="#2563eb" strokeWidth="1.5" markerStart="url(#dimArrow)" markerEnd="url(#dimArrow)" />
        <text x="450" y="165" textAnchor="middle" fill="#1e40af" fontSize="10" fontWeight="bold">
          LENGTH BETWEEN PERPENDICULARS (LBP) = {specs.lbp}
        </text>
      </g>
    </g>
  );
}

// ----------------------------------------------------------------------------------
// VIEW 2: FULL 3D ISOMETRIC SHIP MODEL
// ----------------------------------------------------------------------------------
function Vessel3DIsometricModel({
  specs,
  activeCompId,
  onSelectComp,
}: {
  specs: ReturnType<typeof extractKeySpecs>;
  activeCompId: string;
  onSelectComp: (id: string) => void;
}) {
  return (
    <g transform="translate(480, 240)">
      {/* Waterline Reference Plane (Isometric Grid) */}
      <ellipse cx="0" cy="50" rx="460" ry="120" fill="none" stroke="#cbd5e1" strokeWidth="1" strokeDasharray="6 6" />

      {/* 3D Hull Form: Port & Starboard Sheer Volume */}
      {/* Keel Line & Lower Shell */}
      <path
        d="M -380 40 Q -100 80 280 80 L 400 30"
        fill="none"
        stroke="#0f172a"
        strokeWidth="3"
      />

      {/* Port Outer Hull Surface */}
      <polygon
        points="-380,40 -400,-20 -280,-35 340,-25 420,-10 400,30"
        fill="url(#hullFaceGrad)"
        stroke="#0f172a"
        strokeWidth="2.5"
      />

      {/* Bulbous Bow (Isometric 3D) */}
      <g onClick={() => onSelectComp("forepeak")} className="cursor-pointer">
        <ellipse cx="415" cy="40" rx="25" ry="15" fill="#7dd3fc" stroke="#0f172a" strokeWidth="2" />
        <text x="420" y="65" textAnchor="middle" fill="#0284c7" fontSize="8" fontWeight="bold">BULBOUS BOW</text>
      </g>

      {/* Main Weather Deck Surface (Isometric Plane) */}
      <polygon
        points="-400,-20 -320,-70 280,-65 420,-10 340,-25"
        fill="#f1f5f9"
        stroke="#0f172a"
        strokeWidth="2"
      />

      {/* Cargo Hatch Covers (3D Raised Coamings) */}
      {/* Hatch 2 */}
      <g onClick={() => onSelectComp("cargo1")} className="cursor-pointer">
        <polygon
          points="80,-38 240,-35 230,-55 70,-58"
          fill="#cbd5e1"
          stroke="#0f172a"
          strokeWidth="1.5"
        />
        <text x="155" y="-45" textAnchor="middle" fill="#334155" fontSize="8" fontWeight="bold">HATCH 2</text>
      </g>

      {/* Hatch 1 */}
      <g onClick={() => onSelectComp("cargo1")} className="cursor-pointer">
        <polygon
          points="-120,-42 40,-39 30,-59 -130,-62"
          fill="#cbd5e1"
          stroke="#0f172a"
          strokeWidth="1.5"
        />
        <text x="-45" y="-48" textAnchor="middle" fill="#334155" fontSize="8" fontWeight="bold">HATCH 1</text>
      </g>

      {/* Deck Cargo Crane in 3D */}
      <g>
        <cylinder cx="60" cy="-45" rx="8" ry="4" height="25" />
        <rect x="54" y="-70" width="12" height="25" fill="#94a3b8" stroke="#0f172a" strokeWidth="1.5" />
        {/* Crane Jib Arm */}
        <polygon points="60,-70 190,-120 186,-116 60,-66" fill="#64748b" stroke="#0f172a" strokeWidth="1.5" />
      </g>

      {/* Superstructure Accommodation Block (3D Tiered Isometric) */}
      <g onClick={() => onSelectComp("wheelhouse")} className="cursor-pointer">
        {/* Lower Tier */}
        <polygon
          points="-360,-25 -220,-28 -210,-75 -350,-70"
          fill="#ffffff"
          stroke="#0f172a"
          strokeWidth="2"
        />
        {/* Middle Tier */}
        <polygon
          points="-340,-70 -230,-73 -220,-110 -330,-105"
          fill="#ffffff"
          stroke="#0f172a"
          strokeWidth="2"
        />
        {/* Navigation Bridge (With Extended Bridge Wings) */}
        <polygon
          points="-350,-105 -210,-108 -190,-135 -330,-130"
          fill="#dbeafe"
          stroke="#0f172a"
          strokeWidth="2"
        />
        {/* Front Windows */}
        <polygon points="-270,-115 -215,-116 -200,-130 -255,-129" fill="#0284c7" stroke="#0f172a" strokeWidth="1" />

        {/* 3D Funnel */}
        <polygon points="-330,-90 -300,-92 -295,-140 -325,-138" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.5" />

        {/* Main Mast & 3D Radars */}
        <line x1="-270" y1="-132" x2="-270" y2="-185" stroke="#0f172a" strokeWidth="2.5" />
        <ellipse cx="-270" cy="-185" rx="20" ry="5" fill="#3b82f6" stroke="#0f172a" strokeWidth="1.5" />
        <text x="-270" y="-195" textAnchor="middle" fill="#1e40af" fontSize="8" fontWeight="bold">RADAR SCANNER</text>
      </g>

      {/* Aft Propulsion: Propeller & Rudder (3D) */}
      <g onClick={() => onSelectComp("steering")} className="cursor-pointer">
        <ellipse cx="-395" cy="50" rx="15" ry="8" fill="#3b82f6" stroke="#0f172a" strokeWidth="1.5" />
        <polygon points="-410,40 -410,80 -395,80 -395,40" fill="#94a3b8" stroke="#0f172a" strokeWidth="1.5" />
      </g>

      {/* Dimension Line: Breadth (Beam) */}
      <g>
        <line x1="340" y1="-25" x2="420" y2="-10" stroke="#2563eb" strokeWidth="1.5" markerStart="url(#dimArrow)" markerEnd="url(#dimArrow)" />
        <text x="390" y="-28" fill="#1e40af" fontSize="10" fontWeight="bold">BEAM: {specs.width}</text>
      </g>
    </g>
  );
}

// ----------------------------------------------------------------------------------
// VIEW 3: OUTBOARD PROFILE & RIGGING PLAN
// ----------------------------------------------------------------------------------
function VesselOutboardProfile({
  specs,
  activeCompId,
  onSelectComp,
}: {
  specs: ReturnType<typeof extractKeySpecs>;
  activeCompId: string;
  onSelectComp: (id: string) => void;
}) {
  return (
    <g transform="translate(60, 220)">
      {/* Design Waterline (DWL) */}
      <line x1="30" y1="45" x2="880" y2="45" stroke="#0284c7" strokeWidth="1.5" strokeDasharray="14 4 4 4" />
      <text x="40" y="38" fill="#0284c7" fontSize="9" fontWeight="bold">DWL (DRAFT = {specs.draft})</text>

      {/* Complete Outboard Shell Profile */}
      <path
        d="M 50 15 L 70 85 Q 90 120 160 120 L 780 120 Q 840 120 865 95 Q 875 75 860 45 L 820 20 L 810 -35 L 860 -35 L 850 -48 L 740 -48 L 740 -20 L 250 -20 L 250 15 Z"
        fill="#ffffff"
        stroke="#0f172a"
        strokeWidth="2.5"
      />

      {/* Antifouling Boot-topping stripe along waterline */}
      <path
        d="M 58 35 L 840 35 L 855 55 L 68 55 Z"
        fill="#ef4444"
        fillOpacity="0.15"
        stroke="#ef4444"
        strokeWidth="1"
        strokeDasharray="4 2"
      />
      <text x="460" y="49" textAnchor="middle" fill="#b91c1c" fontSize="8" fontWeight="bold">
        BOOT-TOPPING LINE (ANTIFOULING)
      </text>

      {/* Anchor Hawse Pipe & Port Anchor */}
      <g>
        <ellipse cx="805" cy="-10" rx="8" ry="14" fill="#0f172a" />
        <polygon points="805,-2 795,12 815,12" fill="#334155" stroke="#0f172a" strokeWidth="1.5" />
        <text x="805" y="24" textAnchor="middle" fill="#0f172a" fontSize="7.5" fontWeight="bold">PORT ANCHOR</text>
      </g>

      {/* Plimsoll Mark (Load Line Disc) at Midships */}
      <g transform="translate(460, 45)">
        <circle cx="0" cy="0" r="10" fill="none" stroke="#0f172a" strokeWidth="1.5" />
        <line x1="-16" y1="0" x2="16" y2="0" stroke="#0f172a" strokeWidth="1.5" />
        <text x="-25" y="4" fill="#0f172a" fontSize="8" fontWeight="bold">S</text>
        <text x="18" y="4" fill="#0f172a" fontSize="8" fontWeight="bold">W</text>
        <text x="0" y="-14" textAnchor="middle" fill="#64748b" fontSize="7">LOAD LINE</text>
      </g>

      {/* Superstructure & Bridge Exterior */}
      <polygon points="180,-20 330,-20 330,-60 200,-60" fill="#ffffff" stroke="#0f172a" strokeWidth="2" />
      <polygon points="200,-60 330,-60 330,-95 210,-95" fill="#ffffff" stroke="#0f172a" strokeWidth="2" />
      <polygon points="210,-95 330,-95 345,-125 210,-125" fill="#f8fafc" stroke="#0f172a" strokeWidth="2" />

      {/* Bridge Windows */}
      <line x1="230" y1="-115" x2="340" y2="-115" stroke="#0284c7" strokeWidth="3" />

      {/* Navigation Lights: Masthead, Port/Starboard */}
      <circle cx="265" cy="-170" r="3" fill="#fbbf24" stroke="#0f172a" strokeWidth="1" />
      <circle cx="340" cy="-118" r="2.5" fill="#22c55e" stroke="#0f172a" strokeWidth="1" />

      {/* Outboard Deck Cargo Cranes */}
      <g>
        <rect x="545" y="-60" width="16" height="40" fill="#cbd5e1" stroke="#0f172a" strokeWidth="1.5" />
        <line x1="553" y1="-60" x2="680" y2="-110" stroke="#0f172a" strokeWidth="3" />
      </g>
    </g>
  );
}

// ----------------------------------------------------------------------------------
// VIEW 4: TOP GENERAL ARRANGEMENT DECK PLAN
// ----------------------------------------------------------------------------------
function VesselDeckPlan({
  specs,
  activeCompId,
  onSelectComp,
}: {
  specs: ReturnType<typeof extractKeySpecs>;
  activeCompId: string;
  onSelectComp: (id: string) => void;
}) {
  return (
    <g transform="translate(60, 220)">
      {/* Centerline (CL) */}
      <line x1="30" y1="0" x2="880" y2="0" stroke="#0284c7" strokeWidth="1" strokeDasharray="16 4 4 4" />
      <text x="40" y="-8" fill="#0284c7" fontSize="9" fontWeight="bold">CENTERLINE (CL)</text>

      {/* Deck Plan Outer Outline (Forecastle -> Main Deck -> Poop Deck) */}
      <path
        d="M 60 -40 Q 90 -65 180 -65 L 720 -65 Q 820 -65 860 0 Q 820 65 720 65 L 180 65 Q 90 65 60 40 Z"
        fill="#f8fafc"
        stroke="#0f172a"
        strokeWidth="2.5"
      />

      {/* Forecastle Mooring Area */}
      <g onClick={() => onSelectComp("forecastle")} className="cursor-pointer">
        <circle cx="810" cy="-30" r="8" fill="#cbd5e1" stroke="#0f172a" strokeWidth="1.5" />
        <circle cx="810" cy="30" r="8" fill="#cbd5e1" stroke="#0f172a" strokeWidth="1.5" />
        <text x="810" y="4" textAnchor="middle" fill="#0f172a" fontSize="8" fontWeight="bold">WINDLASSES</text>
      </g>

      {/* Cargo Hatch 2 (Plan View) */}
      <g onClick={() => onSelectComp("cargo1")} className="cursor-pointer">
        <rect x="560" y="-45" width="180" height="90" fill="#e2e8f0" stroke="#0f172a" strokeWidth="2" />
        <text x="650" y="5" textAnchor="middle" fill="#334155" fontSize="9" fontWeight="bold">
          CARGO HATCH NO. 2 (18.0m x 9.0m)
        </text>
      </g>

      {/* Deck Crane 1 & 2 Pedestals */}
      <circle cx="545" cy="0" r="14" fill="#94a3b8" stroke="#0f172a" strokeWidth="2" />
      <text x="545" y="4" textAnchor="middle" fill="white" fontSize="7" fontWeight="bold">CRANE</text>

      {/* Cargo Hatch 1 (Plan View) */}
      <g onClick={() => onSelectComp("cargo1")} className="cursor-pointer">
        <rect x="350" y="-45" width="175" height="90" fill="#e2e8f0" stroke="#0f172a" strokeWidth="2" />
        <text x="437" y="5" textAnchor="middle" fill="#334155" fontSize="9" fontWeight="bold">
          CARGO HATCH NO. 1 (17.5m x 9.0m)
        </text>
      </g>

      {/* Superstructure / Wheelhouse Deck Top View (With Bridge Wings) */}
      <g onClick={() => onSelectComp("wheelhouse")} className="cursor-pointer">
        <polygon
          points="180,-75 320,-75 320,-50 330,-50 330,50 320,50 320,75 180,75"
          fill="#bfdbfe"
          stroke="#0f172a"
          strokeWidth="2"
        />
        {/* Bridge Wing Consoles */}
        <rect x="310" y="-72" width="8" height="15" fill="#1d4ed8" />
        <rect x="310" y="57" width="8" height="15" fill="#1d4ed8" />
        <text x="250" y="4" textAnchor="middle" fill="#1e40af" fontSize="9" fontWeight="bold">
          BRIDGE NAVIGATION DECK & WINGS
        </text>
      </g>

      {/* Breadth Dimension Line */}
      <g>
        <line x1="500" y1="-80" x2="500" y2="80" stroke="#2563eb" strokeWidth="1.5" markerStart="url(#dimArrow)" markerEnd="url(#dimArrow)" />
        <text x="510" y="4" fill="#1e40af" fontSize="10" fontWeight="bold">
          BEAM = {specs.width}
        </text>
      </g>
    </g>
  );
}

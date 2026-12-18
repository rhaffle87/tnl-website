"""Itemized Room B-301 cabinet equipment catalog sourced from the 3 physical lab cabinets."""

from __future__ import annotations

from typing import Any

from models.content import Equipment


def _item(
    name: str,
    brand: str,
    quantity: int,
    cabinet: str,
    category: str,
    specs_en: str,
    specs_id: str,
    *,
    name_id: str | None = None,
    category_id: str | None = None,
    unit_note: str | None = None,
) -> dict[str, Any]:
    brand_en = f"Brand: {brand}" if brand and brand != "-" else "Unbranded / Lab Inventory"
    brand_id = f"Merk: {brand}" if brand and brand != "-" else "Inventaris Lab"
    suffix_en = f" ({unit_note})" if unit_note else ""
    suffix_id = f" ({unit_note})" if unit_note else ""
    return {
        "name": name,
        "name_id": name_id or name,
        "category": category,
        "category_id": category_id,
        "specs": f"{brand_en} · {specs_en}{suffix_en}",
        "specs_id": f"{brand_id} · {specs_id}{suffix_id}",
        "quantity": quantity,
        "location": f"Ruang B-301 · {cabinet}",
        "location_id": f"Ruang B-301 · {cabinet}",
    }


CABINET_EQUIPMENT_SPECS: list[dict[str, Any]] = [
    # ── Lemari 1 (21 items) ──────────────────────────────────────────────────
    _item(
        "ZTE Indoor Access Point", "ZTE", 1, "Lemari 1", "networking",
        "Indoor Wi-Fi access point for WLAN coverage and wireless LAN practicum.",
        "Access point Wi-Fi dalam ruang untuk pengujian cakupan WLAN dan praktikum jaringan nirkabel.",
    ),
    _item(
        "Evaluation Board WIZFi 250", "WIZnet", 2, "Lemari 1", "sdr",
        "Embedded Wi-Fi module evaluation board (802.11b/g/n) for IoT wireless prototyping.",
        "Board evaluasi modul Wi-Fi tertanam (802.11b/g/n) untuk purwarupa nirkabel IoT.",
    ),
    _item(
        "Modem ADSL", "Wintek Kit", 6, "Lemari 1", "networking",
        "ADSL broadband CPE modem units for subscriber line and WAN access practicum.",
        "Modem pelanggan ADSL untuk praktikum saluran pelanggan dan akses WAN.",
    ),
    _item(
        "Teller Box", "TomMade", 1, "Lemari 1", "other",
        "Hardware teller interface enclosure for telecom terminal integration testing.",
        "Unit antarmuka perangkat keras teller untuk pengujian integrasi terminal telekomunikasi.",
    ),
    _item(
        "Wireless Home Antenna", "SMC", 1, "Lemari 1", "sdr",
        "Directional/indoor home wireless antenna for 2.4 GHz link-budget experiments.",
        "Antena nirkabel rumahan untuk eksperimen link-budget pita 2,4 GHz.",
    ),
    _item(
        "Antenna TV Indoor", "Rayden", 1, "Lemari 1", "sdr",
        "Indoor UHF/VHF broadcast reception antenna for terrestrial RF signal observation.",
        "Antena penerima siaran UHF/VHF dalam ruang untuk pengamatan sinyal RF terestrial.",
    ),
    _item(
        "IP Phone", "Mitel", 19, "Lemari 1", "VoIP & Telephony",
        "Enterprise VoIP desk handsets supporting SIP/MiNET voice-over-IP practicum.",
        "Pesawat telepon VoIP enterprise pendukung praktikum komunikasi suara berbasis IP (SIP/MiNET).",
        category_id="VoIP & Teleponi",
    ),
    _item(
        "Wireless IP Phone", "Linksys", 1, "Lemari 1", "VoIP & Telephony",
        "Wi-Fi VoIP handset for wireless SIP call routing and QoS testing.",
        "Telepon VoIP nirkabel Wi-Fi untuk pengujian routing panggilan SIP dan QoS.",
        category_id="VoIP & Teleponi",
    ),
    _item(
        "IP Telephony System", "Linksys", 1, "Lemari 1", "VoIP & Telephony",
        "Compact IP-PBX call control appliance for internal VoIP extension switching.",
        "Sistem kendali IP-PBX ringkas untuk switching ekstensi VoIP internal laboratorium.",
        category_id="VoIP & Teleponi",
    ),
    _item(
        "VoIP Phone Adaptor", "Linksys", 1, "Lemari 1", "VoIP & Telephony",
        "Analog Telephone Adapter (ATA) bridging legacy FXS handsets to VoIP networks.",
        "Adaptor telepon analog (ATA) penghubung pesawat telepon FXS ke jaringan VoIP.",
        category_id="VoIP & Teleponi",
    ),
    _item(
        "HF Automatic Antenna Tuner", "Icom", 1, "Lemari 1", "sdr",
        "Automatic impedance-matching antenna tuner for high-frequency radio transceivers.",
        "Penala impedansi antena otomatis untuk sistem pemancar-penerima radio frekuensi tinggi (HF).",
    ),
    _item(
        "USRP N200", "Ettus", 1, "Lemari 1", "sdr",
        "Networked Gigabit Ethernet Software Defined Radio transceiver platform for RF & 4G/5G research.",
        "Platform Software Defined Radio berbasis Gigabit Ethernet untuk riset RF, GNU Radio, dan nirkabel.",
    ),
    _item(
        "Outdoor Access Point", "EnGenius", 3, "Lemari 1", "networking",
        "Weather-sealed outdoor Wi-Fi access points for point-to-point and campus wireless links.",
        "Access point luar ruang tahan cuaca untuk tautan nirkabel point-to-point dan area kampus.",
    ),
    _item(
        "Evaluation / Development System", "Analog System", 1, "Lemari 1", "test_tool",
        "Analog & mixed-signal development trainer board for circuit characterization.",
        "Sistem evaluasi dan pengembangan sinyal analog serta campuran untuk karakterisasi rangkaian.",
    ),
    _item(
        "Antenna Courvete", "Algon", 1, "Lemari 1", "sdr",
        "RF antenna element for propagation pattern and gain measurement exercises.",
        "Elemen antena RF untuk latihan pengukuran pola radiasi dan penguatan sinyal.",
    ),
    _item(
        "Wireless Hard Drive (Air Live)", "Air Live", 5, "Lemari 1", "networking",
        "Wireless network storage enclosures for local file sharing over Wi-Fi topologies.",
        "Perangkat penyimpanan nirkabel jaringan untuk berbagi berkas pada topologi Wi-Fi.",
        name_id="Wireless Hardrive (Air Live)",
    ),
    _item(
        "USB Portable Discate", "-", 2, "Lemari 1", "other",
        "Portable USB legacy diskette drives for archived equipment firmware and drivers.",
        "Penggerak disket portabel USB untuk arsip firmware dan driver perangkat lawas.",
    ),
    _item(
        "Power Cable & Adapter (1 Box)", "-", 1, "Lemari 1", "other",
        "Assorted DC/AC power cords and regulated adapters stored in cabinet kit box.",
        "Beragam kabel daya dan adaptor teregulasi tersimpan dalam satu kotak perlengkapan.",
        name_id="Kabel Power + Adaptor (1 Kotak)",
        unit_note="1 Box",
    ),
    _item(
        "Copper Cable (1 Box)", "-", 1, "Lemari 1", "other",
        "Bulk copper twisted-pair and hookup conductors for physical-layer cabling labs.",
        "Persediaan kabel tembaga untuk praktikum instalasi dan lapisan fisik jaringan.",
        name_id="Kabel Tembaga (1 Kotak)",
        unit_note="1 Box",
    ),
    _item(
        "Antenna Bracket (1 Set)", "-", 1, "Lemari 1", "other",
        "Mounting bracket hardware set for outdoor and indoor RF antenna mast alignment.",
        "Satu set dudukan penyangga untuk pemasangan dan penyelarasan arah antena RF.",
        name_id="Bracket Antenna (1 Set)",
        unit_note="1 Set",
    ),
    _item(
        "Digital TV Stick", "Digital Energy", 4, "Lemari 1", "sdr",
        "USB digital TV tuner dongles (RTL/DVB-T) usable as wideband SDR receivers.",
        "Dongle penerima TV digital USB yang dapat difungsikan sebagai penerima SDR pita lebar.",
    ),

    # ── Lemari 2 (23 items) ──────────────────────────────────────────────────
    _item(
        "Router Bridge", "Zyxel", 2, "Lemari 2", "networking",
        "Dedicated bridge/edge routers for Layer-2/Layer-3 interconnection practicum.",
        "Router bridge untuk praktikum interkoneksi jaringan Layer-2 dan Layer-3.",
    ),
    _item(
        "Switch 100 Mbps 5 Port", "TP-Link", 1, "Lemari 2", "networking",
        "Compact 5-port Fast Ethernet unmanaged desktop switch for small subnet labs.",
        "Switch desktop Fast Ethernet 5 port ringkas untuk sub-jaringan praktikum kecil.",
    ),
    _item(
        "Switch 100 Mbps 16 Port", "TP-Link", 1, "Lemari 2", "networking",
        "16-port Fast Ethernet rack switch for multi-host LAN practicum setups.",
        "Switch 16 port Fast Ethernet untuk konektivitas banyak host pada praktikum LAN.",
    ),
    _item(
        "Switch Gigabit 8 Port", "TP-Link", 1, "Lemari 2", "networking",
        "8-port Gigabit Ethernet switch for high-speed lab cluster interconnects.",
        "Switch Gigabit Ethernet 8 port untuk interkoneksi klaster laboratorium berkecepatan tinggi.",
    ),
    _item(
        "Switch 100 Mbps 24 Port", "SMC", 1, "Lemari 2", "networking",
        "24-port Fast Ethernet workgroup switch for rack distribution experiments.",
        "Switch 24 port Fast Ethernet untuk eksperimen distribusi jaringan di rak.",
    ),
    _item(
        "Switch 100 Mbps 22 Port", "S-Link", 1, "Lemari 2", "networking",
        "22-port Fast Ethernet switch for multi-segment LAN wiring exercises.",
        "Switch 22 port Fast Ethernet untuk latihan pengkabelan LAN multi-segmen.",
    ),
    _item(
        "Multi Meter (Sanhwa)", "Sanhwa", 1, "Lemari 2", "test_tool",
        "Precision bench/handheld multimeter for continuity, voltage, and impedance checks.",
        "Multimeter presisi untuk pemeriksaan kontinuitas, tegangan, dan impedansi rangkaian.",
    ),
    _item(
        "OTDR (Saluki)", "Saluki", 1, "Lemari 2", "optical",
        "Optical Time Domain Reflectometer for fiber attenuation profiling and fault location.",
        "OTDR Saluki untuk pemetaan redaman serat optik dan pelacakan titik gangguan kabel optik.",
    ),
    _item(
        "Cable Tester", "Promax", 2, "Lemari 2", "test_tool",
        "Structured copper LAN cable continuity, pinout, and fault diagnostic testers.",
        "Alat uji kontinuitas, pemetaan pin, dan diagnosa kerusakan kabel jaringan terstruktur.",
        name_id="Kabel Tester",
    ),
    _item(
        "Multi Meter (Philips)", "Philips", 1, "Lemari 2", "test_tool",
        "Digital multimeter for hardware power rail and signal-path diagnostics.",
        "Multimeter digital untuk diagnosa catu daya perangkat dan jalur sinyal elektronika.",
    ),
    _item(
        "Router RB9512n", "MikroTik", 6, "Lemari 2", "networking",
        "RouterBOARD wireless/Ethernet routers running RouterOS for routing and firewall labs.",
        "Router RouterBOARD RB9512n berbasis RouterOS untuk praktikum routing, NAT, dan firewall.",
    ),
    _item(
        "Switch RB260GSP", "MikroTik", 1, "Lemari 2", "networking",
        "5-port Gigabit PoE-out smart switch with SFP cage running SwOS.",
        "Switch pintar MikroTik Gigabit 5 port dengan dukungan PoE-out dan slot SFP.",
    ),
    _item(
        "Cloud Core Router 2004", "MikroTik", 1, "Lemari 2", "networking",
        "ARM64 Cloud Core Router (CCR2004) with 10G/25G optical cages for core routing research.",
        "Router inti Cloud Core CCR2004 berkemampuan 10G/25G SFP+ untuk riset routing berkecepatan tinggi.",
    ),
    _item(
        "Cloud Core Router 1009", "MikroTik", 1, "Lemari 2", "networking",
        "9-core Tilera Cloud Core Router (CCR1009) for BGP peering, VLAN, and QoS testbeds.",
        "Router Cloud Core CCR1009 9-core untuk testbed BGP peering, VLAN, dan manajemen lalu lintas QoS.",
    ),
    _item(
        "LAN Adapter", "Compex", 1, "Lemari 2", "networking",
        "Dedicated wired Ethernet network interface adapter for lab host connectivity testing.",
        "Adaptor antarmuka jaringan Ethernet kabel untuk pengujian konektivitas host laboratorium.",
    ),
    _item(
        "Module WIC-2A/S", "Cisco", 1, "Lemari 2", "networking",
        "2-Port Async/Sync Serial WAN Interface Card for Cisco modular router uplinks.",
        "Kartu antarmuka WAN serial 2 port (WIC-2A/S) untuk router modular Cisco.",
    ),
    _item(
        "Router 1841", "Cisco", 3, "Lemari 2", "networking",
        "Integrated Services Routers (Cisco 1841) with FastEthernet & modular WIC bays for CCNA labs.",
        "Router seri 1841 modular dengan slot WIC dan FastEthernet untuk praktikum routing Cisco.",
    ),
    _item(
        "Switch Catalyst 24 Port 2960", "Cisco", 3, "Lemari 2", "networking",
        "Cisco Catalyst 2960 24-Port managed Layer-2 switches for VLAN, STP, and EtherChannel practicum.",
        "Switch managed Catalyst 2960 24 port untuk praktikum VLAN, STP, trunking, dan port security.",
    ),
    _item(
        "Wireless Access Point 150Mb", "Blue-Link", 1, "Lemari 2", "networking",
        "802.11n 150 Mbps wireless access point for basic indoor Wi-Fi coverage drills.",
        "Access point nirkabel 802.11n 150 Mbps untuk simulasi cakupan jaringan Wi-Fi dasar.",
    ),
    _item(
        "RJ45 Cable (1 Box)", "-", 1, "Lemari 2", "other",
        "Pre-terminated Cat5e/Cat6 RJ45 patch cords and UTP stock stored in one kit box.",
        "Satu kotak berisi kabel patch RJ45 Cat5e/Cat6 siap pakai untuk perakitan topologi rack.",
        name_id="Kabel RJ45 (1 Kotak)",
        unit_note="1 Box",
    ),
    _item(
        "Antenna Cable (1 Box)", "-", 1, "Lemari 2", "other",
        "Coaxial RF jumper cables and SMA/N-type pigtails stored in one kit box.",
        "Satu kotak berisi kabel koaksial jumper RF dan konektor pigtail antena.",
        name_id="Kabel Antenna (1 Kotak)",
        unit_note="1 Box",
    ),
    _item(
        "PCB Board (1 Box)", "-", 1, "Lemari 2", "other",
        "Printed circuit boards and prototyping substrates for telecom hardware assembly.",
        "Satu kotak papan PCB dan substrat purwarupa untuk perakitan perangkat keras telekomunikasi.",
        name_id="Papan PCB (1 Kotak)",
        unit_note="1 Box",
    ),
    _item(
        "Console Cable (1 Box)", "-", 1, "Lemari 2", "other",
        "RJ45-to-DB9/USB serial rollover console cables for Cisco and MikroTik CLI access.",
        "Satu kotak kabel konsol serial (RJ45/DB9/USB) untuk akses CLI router dan switch.",
        name_id="Kabel Console (1 Kotak)",
        unit_note="1 Box",
    ),

    # ── Lemari 3 (18 items) ──────────────────────────────────────────────────
    _item(
        "White Noise Generator", "Ando", 1, "Lemari 3", "test_tool",
        "Precision wideband noise source for SNR margin, channel impairment, and receiver testing.",
        "Pembangkit derau putih presisi untuk pengujian margin SNR, gangguan kanal, dan penerima.",
    ),
    _item(
        "PSOPHOMeter", "Ando", 1, "Lemari 3", "test_tool",
        "Psophometric audio/voiceband weighted noise and transmission level measuring set.",
        "Alat ukur derau tertimbang psopometrik dan level transmisi kanal suara telekomunikasi.",
    ),
    _item(
        "Pre-Amplifier", "Anritsu", 1, "Lemari 3", "sdr",
        "Low-noise RF pre-amplifier stage for boosting weak signal paths prior to spectrum analysis.",
        "Penguat awal (pre-amplifier) derau rendah untuk penguatan sinyal RF lemah sebelum pengukuran.",
    ),
    _item(
        "Switching Inverter DC - AC", "B Hertz", 1, "Lemari 3", "test_tool",
        "Switched-mode DC-to-AC power conversion unit for benchtop equipment supply exercises.",
        "Inverter switching DC ke AC untuk eksperimen konversi daya dan catu perangkat meja uji.",
    ),
    _item(
        "PCM Trainer", "Feedback", 1, "Lemari 3", "test_tool",
        "Pulse Code Modulation educational trainer covering sampling, quantization, and TDM framing.",
        "Kit trainer modulasi PCM untuk praktikum pencuplikan, kuantisasi, dan framing TDM digital.",
    ),
    _item(
        "RF Signal Generator", "GW Instek", 1, "Lemari 3", "test_tool",
        "Continuous-wave and modulated RF source for receiver sensitivity and filter sweep testing.",
        "Generator sinyal RF untuk pengujian sensitivitas penerima dan sapuan frekuensi filter.",
    ),
    _item(
        "Digital Multi Meter", "Hameg", 1, "Lemari 3", "test_tool",
        "Precision Hameg bench digital multimeter for laboratory electrical measurements.",
        "Multimeter digital meja Hameg berpresisi tinggi untuk pengukuran listrik laboratorium.",
    ),
    _item(
        "Oscillator", "HP", 1, "Lemari 3", "test_tool",
        "Hewlett-Packard precision reference signal oscillator for analog/RF circuit excitation.",
        "Osilator referensi presisi Hewlett-Packard untuk eksitasi sinyal rangkaian analog dan RF.",
        name_id="Osillator",
    ),
    _item(
        "OmniBER 717", "HP", 1, "Lemari 3", "test_tool",
        "HP OmniBER 717 multi-rate SDH/SONET/PDH bit-error-rate & jitter communications analyzer.",
        "Penganalisis Bit Error Rate (BER) dan jitter HP OmniBER 717 untuk sistem transmisi SDH/PDH.",
    ),
    _item(
        "DC Power Supply", "HP", 1, "Lemari 3", "test_tool",
        "Regulated Hewlett-Packard programmable bench DC power supply for RF/telecom modules.",
        "Catu daya DC teregulasi Hewlett-Packard untuk menyuplai modul RF dan perangkat praktikum.",
    ),
    _item(
        "HF Transceiver", "Icom", 3, "Lemari 3", "sdr",
        "High-frequency SSB/CW radio transceivers for ionospheric propagation & long-range comms labs.",
        "Pemancar-penerima radio HF untuk riset propagasi radio jarak jauh dan praktikum komunikasi.",
    ),
    _item(
        "FM Transceiver", "Icom", 1, "Lemari 3", "sdr",
        "VHF/UHF frequency-modulated transceiver for narrowband voice & analog modulation demos.",
        "Transceiver modulasi frekuensi (FM) VHF/UHF untuk demonstrasi komunikasi suara radio.",
    ),
    _item(
        "Flutter Meter", "Meguro", 1, "Lemari 3", "test_tool",
        "Meguro speed-variation and wow/flutter precision analyzer for signal stability diagnostics.",
        "Alat ukur stabilitas frekuensi/kecepatan sinyal Meguro untuk diagnosa distorsi audio dan transmisi.",
    ),
    _item(
        "Versa Tuner", "MJF", 1, "Lemari 3", "sdr",
        "Manual high-power RF antenna impedance matching tuner with built-in SWR/wattmeter bridge.",
        "Penala antena MFJ dengan jembatan SWR/daya bawaan untuk penyesuaian impedansi transmisi RF.",
    ),
    _item(
        "A-D Converter Circuit Trainer", "Ogawa Seiki", 1, "Lemari 3", "test_tool",
        "Analog-to-Digital signal conversion hardware trainer for digital communications coursework.",
        "Kit trainer konversi sinyal Analog ke Digital (A-D) untuk mata kuliah komunikasi digital.",
    ),
    _item(
        "Signal Generator (Rohde & Schwarz)", "Rohde & Schwarz", 1, "Lemari 3", "test_tool",
        "Laboratory-grade Rohde & Schwarz signal generator for precision RF modulation and calibration.",
        "Generator sinyal kelas laboratorium Rohde & Schwarz untuk kalibrasi dan modulasi RF presisi.",
    ),
    _item(
        "DVD Player", "Sony", 1, "Lemari 3", "other",
        "Digital optical disc media playback source for A/V codec and baseband signal demos.",
        "Pemutar media cakram optik digital untuk sumber uji sinyal audio-video baseband.",
    ),
    _item(
        "Variable Frequency Oscillator", "Terra Com", 1, "Lemari 3", "test_tool",
        "Continuously tunable laboratory oscillator for carrier injection and superheterodyne mixing.",
        "Osilator frekuensi variabel untuk injeksi sinyal pembawa dan eksperimen mixing frekuensi.",
        name_id="Variable Frequency Osillator",
    ),
]


def build_cabinet_equipment(start_order: int = 10) -> list[Equipment]:
    """Instantiate all 62 validated Room B-301 cabinet items with deterministic IDs and order."""
    return [
        Equipment(
            id=f"b301-cab-{index + 1:02d}",
            **spec,
            status="available",
            photo_url=None,
            gallery_images=[],
            order=start_order + index,
            published=True,
        )
        for index, spec in enumerate(CABINET_EQUIPMENT_SPECS)
    ]

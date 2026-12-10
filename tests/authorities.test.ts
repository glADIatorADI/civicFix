import { describe, expect, it } from "vitest";
import { categoryKeys, cityFromCoords, escalationStep, findAuthority, matchCity } from "@/lib/authorities";

describe("matchCity", () => {
  it("recognises cities in addresses, including old names and local scripts", () => {
    expect(matchCity("Karve Road, Erandwane, Pune, Maharashtra 411004")).toBe("pune");
    expect(matchCity("Andheri West, Bombay")).toBe("mumbai");
    expect(matchCity("Koramangala, Bangalore")).toBe("bengaluru");
    expect(matchCity("शनिवार पेठ, पुणे")).toBe("pune");
    expect(matchCity("Nagpur")).toBeNull();
    expect(matchCity(undefined)).toBeNull();
  });
});

describe("findAuthority", () => {
  it("routes a Pune pothole to PMC's Road Department", () => {
    const a = findAuthority("Pune", "pothole");
    expect(a.body).toBe("Pune Municipal Corporation (PMC)");
    expect(a.department).toBe("Road Department");
    expect(a.slaDays).toBe(7);
    expect(a.channels.some((c) => c.value === "1800-1030-222")).toBe(true);
    expect(a.escalation).toHaveLength(3);
  });

  it("routes live wires in Pune to MSEDCL, not PMC", () => {
    const a = findAuthority("Kothrud, Pune", "electrical_hazard");
    expect(a.body).toMatch(/MSEDCL/);
    expect(a.urgent).toBe(true);
    expect(a.channels[0].value).toContain("1912");
    expect(a.jurisdictionNote).toMatch(/Streetlight/);
  });

  it("routes Bengaluru sewage to BWSSB", () => {
    expect(findAuthority("Bengaluru", "sewage").body).toMatch(/BWSSB/);
  });

  it("falls back to national channels for unknown cities", () => {
    const a = findAuthority("Nashik", "garbage");
    expect(a.cityKey).toBe("default");
    expect(a.channels[0].label).toMatch(/Swachhata/);
  });

  it("treats unknown categories as 'other'", () => {
    expect(findAuthority("Pune", "aliens").category).toBe("other");
  });

  it("fills ward and department into the escalation ladder", () => {
    const a = findAuthority("Pune", "streetlight", "Kothrud-Bavdhan");
    expect(escalationStep(a, 1)?.to).toContain("Kothrud-Bavdhan Ward Office");
    expect(escalationStep(a, 3)?.to).toContain("Electrical Department");
    expect(escalationStep(a, 1)?.to).not.toContain("{");
  });

  it("never leaves template placeholders for any city or category", () => {
    for (const city of ["Pune", "Mumbai", "Bengaluru", "Delhi", "Chennai", "Somewhere"]) {
      for (const cat of categoryKeys()) {
        for (const s of findAuthority(city, cat).escalation) expect(s.to).not.toMatch(/[{}]/);
      }
    }
  });
});

describe("cityFromCoords", () => {
  it("places coordinates in known cities when the geocoder is unavailable", () => {
    expect(cityFromCoords(18.5074, 73.8077)).toBe("Pune");
    expect(cityFromCoords(19.076, 72.8777)).toBe("Mumbai");
    expect(cityFromCoords(12.9716, 77.5946)).toBe("Bengaluru");
    expect(cityFromCoords(21.1458, 79.0882)).toBeNull(); // Nagpur
    expect(cityFromCoords(undefined, 1)).toBeNull();
  });
});

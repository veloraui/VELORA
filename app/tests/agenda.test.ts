import { describe, expect, it } from "vitest";
import { dataValida, dentroDoAtendimento, diaDaSemana, horariosLivres, intervalosDoDia, paraHora, paraMinutos, problemaNosIntervalos } from "../worker/lib/agenda";

describe("Horas", () => {
  it("converte para minutos e volta", () => {
    expect(paraMinutos("09:30")).toBe(570);
    expect(paraMinutos("9:05")).toBe(545);
    expect(paraMinutos("24:00")).toBe(1440);
    expect(paraMinutos("25:00")).toBeNull();
    expect(paraMinutos("10h")).toBeNull();
    expect(paraHora(570)).toBe("09:30");
  });
  it("datas e dia da semana", () => {
    expect(diaDaSemana("2026-12-19")).toBe(6); // sábado
    expect(dataValida("2026-02-29")).toBe(false);
    expect(dataValida("2028-02-29")).toBe(true);
    expect(dataValida("19/12/2026")).toBe(false);
  });
});

describe("Dia de atendimento", () => {
  const semana = [
    { dia: 6, inicio: 780, fim: 1080 },
    { dia: 6, inicio: 540, fim: 720 },
    { dia: 1, inicio: 600, fim: 900 },
  ];
  it("pega os intervalos do dia, em ordem", () => {
    expect(intervalosDoDia(semana, [], "2026-12-19")).toEqual([
      { inicio: 540, fim: 720 },
      { inicio: 780, fim: 1080 },
    ]);
    expect(intervalosDoDia(semana, [], "2026-12-20")).toEqual([]);
  });
  it("folga zera o dia", () => {
    expect(intervalosDoDia(semana, [{ de: "2026-12-18", ate: "2026-12-19" }], "2026-12-19")).toEqual([]);
  });
  it("recusa intervalos sobrepostos ou invertidos", () => {
    expect(problemaNosIntervalos([{ inicio: 540, fim: 720 }, { inicio: 700, fim: 800 }])).not.toBeNull();
    expect(problemaNosIntervalos([{ inicio: 600, fim: 540 }])).not.toBeNull();
    expect(problemaNosIntervalos([{ inicio: 540, fim: 720 }, { inicio: 720, fim: 800 }])).toBeNull();
  });
});

describe("Horários livres", () => {
  const dia = [
    { inicio: 540, fim: 720 }, // 9h às 12h
    { inicio: 780, fim: 900 }, // 13h às 15h
  ];
  it("serviço de 1h, a cada 30 min, pulando a pausa e o que está ocupado", () => {
    const ocupados = [{ inicio: 600, fim: 660 }]; // 10h às 11h
    expect(horariosLivres(dia, ocupados, 60, 30).map(paraHora)).toEqual(["09:00", "11:00", "13:00", "13:30", "14:00"]);
  });
  it("corta o que já passou", () => {
    expect(horariosLivres(dia, [], 60, 60, 800).map(paraHora)).toEqual(["14:00"]);
    expect(horariosLivres(dia, [], 60, 60, 780).map(paraHora)).toEqual(["13:00", "14:00"]);
  });
  it("encaixe fora do horário é detectado", () => {
    expect(dentroDoAtendimento(dia, { inicio: 690, fim: 750 })).toBe(false);
    expect(dentroDoAtendimento(dia, { inicio: 540, fim: 600 })).toBe(true);
  });
});

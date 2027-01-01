// Błąd z 2027-01-01: na obciążonym serwerze setContent przekroczył 30 s i dzienna tabela nie wyszła.
jest.mock("puppeteer-core", () => ({ launch: jest.fn() }));

const puppeteer = require("puppeteer-core");
const { renderPng } = require("../src/renderPng");

const PARAMS = { rows: [["Nick"], ["A"]], title: "Bambiki", ts: "", width: 980, scale: 2, executablePath: "x" };

const timeoutError = () =>
  Object.assign(new Error("Navigation timeout of 30000 ms exceeded"), { name: "TimeoutError" });

function makeBrowser(setContent) {
  const page = {
    setViewport: jest.fn().mockResolvedValue(undefined),
    setContent,
    $: jest.fn().mockResolvedValue({ boundingBox: jest.fn().mockResolvedValue({ height: 600 }) }),
    screenshot: jest.fn().mockResolvedValue(Buffer.from("png")),
  };
  return { newPage: jest.fn().mockResolvedValue(page), close: jest.fn().mockResolvedValue(undefined) };
}

beforeEach(() => {
  puppeteer.launch.mockReset();
});

test("render nie czeka na ciszę w sieci i daje wolnemu serwerowi 90 s", async () => {
  const setContent = jest.fn().mockResolvedValue(undefined);
  puppeteer.launch.mockResolvedValue(makeBrowser(setContent));

  await renderPng(PARAMS);

  expect(puppeteer.launch).toHaveBeenCalledWith(expect.objectContaining({ timeout: 90000 }));
  expect(setContent).toHaveBeenCalledWith(expect.any(String), { waitUntil: "load", timeout: 90000 });
});

test("po przekroczeniu czasu zamyka przeglądarkę i próbuje raz jeszcze w nowej", async () => {
  const first = makeBrowser(jest.fn().mockRejectedValue(timeoutError()));
  const second = makeBrowser(jest.fn().mockResolvedValue(undefined));
  puppeteer.launch.mockImplementationOnce(async () => first).mockImplementationOnce(async () => {
    expect(first.close).toHaveBeenCalledTimes(1);
    return second;
  });

  await expect(renderPng(PARAMS)).resolves.toEqual(Buffer.from("png"));
  expect(puppeteer.launch).toHaveBeenCalledTimes(2);
  expect(second.close).toHaveBeenCalledTimes(1);
});

test("dwa przekroczenia czasu kończą się błędem, bez trzeciej próby", async () => {
  puppeteer.launch.mockImplementation(async () => makeBrowser(jest.fn().mockRejectedValue(timeoutError())));

  await expect(renderPng(PARAMS)).rejects.toThrow("Navigation timeout");
  expect(puppeteer.launch).toHaveBeenCalledTimes(2);
});

test("inny błąd niż przekroczenie czasu nie jest ponawiany", async () => {
  puppeteer.launch.mockRejectedValue(new Error("Failed to launch the browser process"));

  await expect(renderPng(PARAMS)).rejects.toThrow("Failed to launch");
  expect(puppeteer.launch).toHaveBeenCalledTimes(1);
});

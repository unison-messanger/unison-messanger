import { useState, type FormEvent } from "react";
import { createAdminClient, errorText, request, type AdminClient } from "./api";

type LoginResult = { accessToken?: string; secondFactorChallenge?: string };

export function AdminLogin({ onLogin }: { onLogin: (client: AdminClient) => void }) {
  const [phone, setPhone] = useState("");
  const [region, setRegion] = useState("RU");
  const [step, setStep] = useState<"phone" | "code" | "secondFactor">("phone");
  const [challenge, setChallenge] = useState("");
  const [code, setCode] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      if (step === "phone") {
        await request("/auth/otp/send", {
          method: "POST",
          body: { region: region.toUpperCase(), phone: phone.trim() },
        });
        setStep("code");
        return;
      }
      const body = step === "secondFactor"
        ? { challenge, secondFactorCode: code.trim() }
        : { phone: phone.trim(), code: code.trim() };
      const result = await request<LoginResult>("/auth/otp/verify", { method: "POST", body });
      if (result.secondFactorChallenge) {
        setChallenge(result.secondFactorChallenge);
        setCode("");
        setStep("secondFactor");
        return;
      }
      if (!result.accessToken) throw new Error("Missing access token");
      const client = createAdminClient(result.accessToken);
      await client.request("/admin/me");
      onLogin(client);
    } catch (error) {
      setError(errorText(error));
    } finally {
      setPending(false);
    }
  }

  function restart() {
    setStep("phone");
    setCode("");
    setChallenge("");
    setError("");
  }

  return (
    <main className="login">
      <form className="panel login-form" onSubmit={submit}>
        <p className="brand">STREAM</p>
        <h1>Вход администратора</h1>
        {step === "phone" ? (
          <div className="phone-fields">
            <label>
              Регион
              <input required value={region} onChange={(event) => setRegion(event.currentTarget.value)}
                pattern="[A-Za-z]{2}" maxLength={2} autoComplete="country" />
            </label>
            <label>
              Номер телефона
              <input required type="tel" value={phone} onChange={(event) => setPhone(event.currentTarget.value)}
                pattern={"\\+[1-9][0-9]{1,14}"} maxLength={16} autoComplete="tel" placeholder="+79990000000" />
            </label>
          </div>
        ) : (
          <label>
            {step === "secondFactor" ? "Код приложения или код восстановления" : `Код для ${phone}`}
            <input required key={step} value={code} onChange={(event) => setCode(event.currentTarget.value)}
              pattern={step === "secondFactor" ? "([0-9]{6}|[A-Fa-f0-9]{16})" : "[0-9]{6}"}
              inputMode={step === "secondFactor" ? "text" : "numeric"} autoComplete="one-time-code"
              maxLength={step === "secondFactor" ? 16 : 6} />
          </label>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions">
          <button className="primary" disabled={pending}>
            {pending ? "Подождите…" : step === "phone" ? "Получить код" : "Войти"}
          </button>
          {step !== "phone" &&
            <button type="button" onClick={restart} disabled={pending}>Изменить номер</button>}
        </div>
      </form>
    </main>
  );
}

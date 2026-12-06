/** CoinGecko attribution per their attribution guide: linked "Data provided by CoinGecko". */
export function CgCredit({ suffix }: { suffix?: string }) {
  return (
    <span>
      Data provided by{" "}
      <a href="https://www.coingecko.com/en/api" target="_blank" rel="noopener" style={{ color: "inherit", textDecoration: "underline", textUnderlineOffset: 3 }}>
        CoinGecko
      </a>
      {suffix ? ` · ${suffix}` : null}
    </span>
  );
}

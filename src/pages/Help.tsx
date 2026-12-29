export function Help() {
  return <div className="stack guide">
    <h3>Příprava nabídky</h3>
    <p>V části Nabídka zadejte zákazníka, datum vystavení a platnost. Platnost můžete vybrat v kalendáři nebo spočítat od vystavení. Zobrazí se na titulním snímku i v souhrnu.</p>
    <p>V Modulech vyberte celý modul nebo ho rozbalte a zaškrtněte jen některé části. Na kartě Struktura upravíte úvod, souhrn, odkaz na kalkulaci a závěr. Pořadí změníte přetažením úchytu nebo kliknutím na něj a výběrem pozice. Na klávesnici použijte mezerník, šipky nahoru a dolů a znovu mezerník. Texty a komentáře spravuje administrátor v Knihovně obsahu pro všechny obchodníky.</p>
    <h3>Procházení snímků</h3>
    <dl>{[["← →", "Předchozí nebo další snímek"], ["Home / End", "První nebo poslední snímek"], ["Esc", "Zavřít otevřené okno"]].map(([key, text]) =>
      <div key={key}><dt><kbd>{key}</kbd></dt><dd>{text}</dd></div>)}</dl>
    <h3>Export a data</h3>
    <p>PowerPoint obsahuje komentáře v poznámkách. U namluveného videa se text včetně názvu zákazníka odešle vybrané hlasové službě. Pro video bez hlasu zvolte „Bez komentáře“.</p>
    <p>Rozepsaná nabídka a hlas se ukládají v tomto prohlížeči i po odhlášení. Změny v knihovně ukládá administrátor pro všechny uživatele.</p>
  </div>;
}

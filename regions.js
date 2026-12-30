// International search options, shared between the toolbar and Google panels.
(() => {
  const countryCodes =
    'NP IN GB US AU CA AE JP KR DE FR ID SG BD PK CN NZ AT BE MY ES BR LK PH QA ZA MX SA AF AL DZ AS AD AO AI AG AR AM AW AZ BS BH BB BY BZ BJ BM BT BO BA BW BN BG BF BI CV KH CM KY CF TD CL CO KM CG CD CK CR CI HR CU CW CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FK FO FJ FI GF PF GA GM GE GH GI GR GL GD GP GU GT GG GN GW GY HT HN HK HU IS IR IQ IE IM IL IT JM JE JO KZ KE KI KP KW KG LA LV LB LS LR LY LI LT LU MO MG MW MV ML MT MH MQ MR MU YT FM MD MC MN ME MS MA MZ MM NA NR NL NC NI NE NG NU NF MK MP NO OM PW PS PA PG PY PE PL PT PR RE RO RU RW BL SH KN LC MF PM VC WS SM ST SN RS SC SL SX SK SI SB SO SS SD SR SE CH SY TW TJ TZ TH TL TG TK TO TT TN TR TM TC TV UG UA UY UZ VU VA VE VN VG VI EH YE ZM ZW XK AX AQ BQ BV CC CX GS HM IO PN SJ TF UM WF'.split(
      ' ',
    );
  const langs =
    'en ne hi ko ja zh-CN zh-TW fr de es it ar af am as az be bg bn bs ca ceb co cs cy da el eo et eu fa fi fil fy ga gd gl gu ha haw he hr ht hu hy id ig is jw ka kk km kn ku ky la lb lo lt lv mg mi mk ml mn mr ms mt my nl no or pa pl ps pt-BR pt-PT qu ro ru sd si sk sl sn so sq sr st su sv sw ta te tg th tk tl tr tt ug uk ur uz vi xh yi yo zu'.split(
      ' ',
    );
  const names = (list, type) => {
    const intl = new Intl.DisplayNames('en', { type });
    return [...new Set(list)]
      .map((k) => [k.toLowerCase(), intl.of(k) || k])
      .sort((a, b) => a[1].localeCompare(b[1]));
  };
  const sites =
    'com com.np co.in co.uk com.au ca co.jp co.kr com.sg com.pk com.bd com.hk co.nz de it es fr nl com.br com.mx ae com.sa com.qa com.my com.tr com.vn co.za co.th com.ph com.tw co.id com.ar at be ch cl co.cr com.co cz dk fi gr ie co.il hu no pl pt ro se lk com.ua com.ng com.eg com.pe com.kw com.bh com.om com.kh com.gh co.ke com.cy com.pr'
      .split(' ')
      .map((v) => ['google.' + v, 'google.' + v]);
  const isGoogle = (s) => {
    try {
      const u = new URL(s);
      return (
        /^(www\.)?google\.(?:com?|[a-z]{2}|(?:co|com)\.[a-z]{2}|cat)$/.test(u.hostname) &&
        u.pathname === '/search'
      );
    } catch {
      return false;
    }
  };
  const link = (q, { country, language, domain }) => {
    const u = new URL(
      'https://www.' + (sites.some((s) => s[0] === domain) ? domain : 'google.com') + '/search',
    );
    u.search = new URLSearchParams({ q, gl: country || 'np', hl: language || 'en', pws: '0' });
    return u.href;
  };
  globalThis.waibaRegions = {
    countries: names(countryCodes, 'region'),
    languages: names(langs, 'language'),
    sites,
    isGoogle,
    link,
  };
})();

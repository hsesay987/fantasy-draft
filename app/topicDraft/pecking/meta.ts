// Written by scripts/buildPecking.ts. List metadata only: no items, so room screens can import it.
export type PeckMeta = { id: string; title: string; stat: string; unit?: string; fmt?: "big" | "int" | "dec"; size: number; source: string; asOf: string };

export const PECKING_META: PeckMeta[] = [
  {"id":"countries-population","title":"Countries by population","stat":"Population","fmt":"big","size":193,"source":"Wikipedia: List of countries by population (United Nations)","asOf":"2026-11-13"},
  {"id":"countries-area","title":"Countries by area","stat":"Area","unit":"km²","fmt":"int","size":193,"source":"Wikipedia: List of countries and dependencies by area","asOf":"2026-11-13"},
  {"id":"countries-gdp","title":"Countries by GDP per person","stat":"GDP per person","unit":"US$","fmt":"int","size":193,"source":"Wikipedia: List of countries by GDP (nominal) per capita (IMF, else World Bank, else UN)","asOf":"2026-11-13"},
  {"id":"cities","title":"Most populous cities","stat":"Population (UN 2025 estimate)","fmt":"big","size":85,"source":"Wikipedia: List of largest cities (UN World Urbanization Prospects 2025)","asOf":"2026-11-13"},
  {"id":"films-boxoffice","title":"Highest-grossing films","stat":"Worldwide box office","unit":"US$","fmt":"big","size":50,"source":"Wikipedia: List of highest-grossing films","asOf":"2026-11-13"},
  {"id":"buildings","title":"Tallest buildings","stat":"Height","unit":"m","fmt":"dec","size":98,"source":"Wikipedia: List of tallest buildings","asOf":"2026-11-13"},
  {"id":"nba-points","title":"NBA all-time scoring","stat":"Career points","unit":"pts","fmt":"int","size":50,"source":"Wikipedia: List of NBA career scoring leaders","asOf":"2026-11-13"},
  {"id":"nfl-passing","title":"NFL all-time passing yards","stat":"Career passing yards","unit":"yds","fmt":"int","size":50,"source":"Wikipedia: List of National Football League career passing yards leaders","asOf":"2026-12-05"},
  {"id":"nfl-receiving","title":"NFL all-time receiving yards","stat":"Career receiving yards","unit":"yds","fmt":"int","size":57,"source":"Wikipedia: List of National Football League career receiving yards leaders","asOf":"2026-12-05"},
  {"id":"pokemon-bst","title":"Pokémon by base stat total","stat":"Base stat total","fmt":"int","size":1025,"source":"PokéAPI","asOf":"2026-11-13"},
  {"id":"rivers","title":"Longest rivers","stat":"Length","unit":"km","fmt":"int","size":100,"source":"Wikipedia: List of river systems by length","asOf":"2026-11-13"},
  {"id":"mountains","title":"Highest mountains","stat":"Height","unit":"m","fmt":"int","size":100,"source":"Wikipedia: List of highest mountains on Earth","asOf":"2026-11-13"},
];

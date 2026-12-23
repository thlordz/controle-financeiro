// O endereço do projeto no Supabase e a chave PÚBLICA dele.
//
// Os dois podem ficar no código e no GitHub sem problema: a chave
// pública (anon / publishable) foi feita para morar no navegador. Quem
// protege os dados são as regras do banco (supabase/esquema.sql): sem
// entrar na conta, ninguém lê nada, e cada um só vê o que é seu.
//
// NUNCA coloque aqui a chave "service_role" (ou "secret"). Essa passa
// por cima de todas as regras e não pode sair do painel do Supabase.
//
// Vazios, as contas ficam desligadas e o app funciona como antes.

export const SUPABASE_URL = 'https://whsqhfsqnegdryvfsrce.supabase.co';
export const SUPABASE_CHAVE = 'sb_publishable_xaA6vx5cJNXOVU8jAGNYnA_j6KT8w93';

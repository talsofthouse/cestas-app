# Contratação online Cestas APP — homologação
- Mensal: R$ 49,90 / R$ 120,00 / R$ 200,00.
- Anual: 10 mensalidades antecipadas, 12 meses de acesso (2 últimos meses gratuitos): R$ 499,00 / R$ 1.200,00 / R$ 2.000,00.
- Pix: pagamento por período, sem débito automático. Cartão: assinatura Mercado Pago mensal ou anual.
- Para novos tenants, a provisão permanece no Super Admin. Não há auto-onboarding, alteração de limites, bloqueio por vencimento ou cancelamento de contratos legados. O administrador precisa verificar pagamento/vigência e cadastrar/atribuir o plano. Não habilitar antes de definir condições comerciais, prazo de acesso, cancelamento e suporte.

## Configuração
1. Abra o portal de desenvolvedores Mercado Pago na **mesma conta de vendedor** e crie uma aplicação dedicada ao Cestas APP. Não reutilize o webhook do JáLevo ou Personal Coach.
2. Em ambiente de homologação: configure `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `MP_COLLECTOR_ID` (opcional: trava adicional; sem ela, o vendedor é verificado diretamente em /users/me), `SUPABASE_SECRET_KEY` (somente servidor). Nunca colocar segredos no Git.
3. Aplique e valide CESTAS_COBRANCA_MERCADOPAGO_SQL.sql em banco apropriado. Verifique grants/RLS, idempotência, conflitos de pagamento, reembolso e cobranças de cartão. SQL aditiva aplicada no banco Cestas APP em 28/12/2026. Testes transacionais dos 12 casos de plano/ciclo/método, aprovação duplicada, estorno e divergência de valor executados com rollback; zero pedidos e pagamentos persistidos. RLS e grants verificados.
4. Configure a URL de webhook https://cestas.talsofthouse.com.br/api/cobranca/webhook com eventos Pagamentos e Planos e assinaturas; validar assinatura x-signature. O código consulta a API do Mercado Pago antes de confirmar qualquer valor. Em homologação usar uma URL isolada e credenciais de teste, ajustando SITE_COBRANCA no código de teste; nunca processar dados reais no preview.
5. Testar Pix e cartão mensal/anual (incluindo pendência, rejeição, pagamento aprovado, assinatura autorizada sem cobrança, assinatura cancelada, webhook duplicado, estorno e autorização forjada), renovação, privacidade, status de pedido e fila do Super Admin.
6. Somente depois da validação, configurar variáveis de produção e `CESTAS_BILLING_ENABLED=true` e publicar. Nenhuma cobrança se esse switch ou os segredos estiverem ausentes. A página pública mantém o estado de configuração até liberação.

A publicação com `CESTAS_BILLING_ENABLED` ausente preserva o CTA de consulta no site público. A compilação executa verificação de leitura quando as credenciais estão configuradas: vendedor autenticado no Mercado Pago e acesso REST à tabela de pedidos; não imprime chaves nem inicia cobranças. É proibido ativar até concluir a homologação de pagamentos.

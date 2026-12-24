package server

import (
	"strings"
	"testing"
)

func prices(t *testing.T, language, currency, address string, amounts ...int64) string {
	all := &catalog{}
	all.Store.Currency = currency
	for _, amount := range amounts {
		item := product{ID: "x", Title: "Bowl", Price: amount, URL: address}
		item.Variant.GroupID = "bowl"
		all.Products = append(all.Products, item)
	}
	var found []string
	for _, item := range testConfig(t).readOffers(all, language) {
		found = append(found, strings.ReplaceAll(item.Price, "\u00a0", " "))
	}
	return strings.Join(found, "|")
}

func TestOffersKeepThePriceTheShopCharges(t *testing.T) {
	const shop = "https://shop.example/bowl"
	config := testConfig(t)
	for _, item := range []struct {
		language, currency string
		amounts            []int64
		want               string
	}{
		{"en", "EUR", []int64{3250}, "€32.50"},
		{"en", "JPY", []int64{1500}, "¥1,500"},
		// Language data alone would show 150,000 dinars here.
		{"en", "RSD", []int64{150_000}, "RSD 1,500"},
		{"en", "EUR", []int64{3000, 2000}, "€20 – €30"},
		{"en", "RSD", []int64{150_000, 240_050}, "RSD 1,500.00–2,400.50"},
		{"it", "EUR", []int64{150_000, 1_500_000}, "1500-15.000 €"},
	} {
		if config.language(item.language) != nil {
			same(t, prices(t, item.language, item.currency, shop, item.amounts...), item.want)
		}
	}
	// An offer needs an address and a currency.
	same(t, prices(t, config.defaultLanguage(), "EUR", "javascript:alert(1)", 1), "")
	same(t, prices(t, config.defaultLanguage(), "", shop, 1), "")
}

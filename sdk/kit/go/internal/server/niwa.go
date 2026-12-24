package server

import (
	"context"
	"log/slog"
	"math"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"time"

	"github.com/romshark/cldr/currency"
	"github.com/romshark/cldr/number"
)

// Niwa: the live catalog in the "offers" section. templates/shell.html adds the chat.

type niwaStore struct{ Store, Base string }

type offer struct{ Title, Price, Image, Alt, URL string }

// Offers are as many as the editor asked for.
func (v sectionView) Offers() []offer {
	return v.View.Offers[:min(v.Section.Count, len(v.View.Offers))]
}

type catalog struct {
	Store    struct{ Currency string }
	Products []product
}

type product struct {
	ID       string
	Title    string
	Price    int64
	Image    string
	ImageAlt string
	URL      string
	Variant  struct{ GroupID string }
}

// getOffers returns the public offers of the store for a page that shows them. There are none when Niwa
// does not answer: the page is made either way.
func (s *server) getOffers(ctx context.Context, page *page) []offer {
	niwa := s.config.niwa
	if niwa == nil || !slices.ContainsFunc(page.Sections, func(item section) bool { return item.Type == "offers" }) {
		return nil
	}
	address := niwa.Base + "/api/stores/" + url.PathEscape(niwa.Store)
	// Five minutes: prices change without a publish in Sanity.
	found, err := s.loader.remember(address, 5*time.Minute, false, func() (*catalog, error) {
		request, err := http.NewRequestWithContext(ctx, http.MethodGet, address, nil)
		if err != nil {
			return nil, err
		}
		found := &catalog{}
		return found, s.loader.send(request, found)
	})
	if err != nil {
		slog.Warn("Niwa offers", "error", err)
		return nil
	}
	return s.config.readOffers(found, page.Language)
}

// Niwa keeps amounts in the unit that Stripe charges. Language data disagrees with it for some
// currencies (it writes RSD without decimals), so the number of decimals is never taken from there.
const (
	noDecimals    = "BIF CLP DJF GNF JPY KMF KRW MGA PYG RWF VND VUV XAF XOF XPF"
	threeDecimals = "BHD IQD JOD KWD LYD OMR TND"
)

// priceOf writes one price, or the lowest and the highest.
func (c *Config) priceOf(amounts []int64, code currency.Code, language string) string {
	digits := 2
	if strings.Contains(noDecimals, code.String()) {
		digits = 0
	} else if strings.Contains(threeDecimals, code.String()) {
		digits = 3
	}
	unit := math.Pow10(digits)
	places := 0
	if slices.ContainsFunc(amounts, func(amount int64) bool { return amount%int64(unit) != 0 }) {
		places = digits
	}
	format := number.Currency(c.language(language).tag, code).WithFractionDigits(places, places)
	low, high := float64(slices.Min(amounts))/unit, float64(slices.Max(amounts))/unit
	if low == high {
		text, _ := format.Format(low)
		return text
	}
	text, _, _ := format.FormatRange(low, high)
	return text
}

func isWebAddress(text string) bool {
	address, err := url.Parse(text)
	if err != nil || address.Host == "" {
		return false
	}
	local := address.Hostname() == "localhost" || address.Hostname() == "127.0.0.1"
	return address.Scheme == "https" || address.Scheme == "http" && local
}

// readOffers makes one card of the variants of a product, with the range of their prices.
func (c *Config) readOffers(all *catalog, language string) []offer {
	code, err := currency.Parse(all.Store.Currency)
	if err != nil {
		return nil
	}
	var names []string
	groups := map[string][]product{}
	for _, item := range all.Products {
		name := item.ID
		if item.Variant.GroupID != "" {
			name = item.Variant.GroupID
		}
		if groups[name] == nil {
			names = append(names, name)
		}
		groups[name] = append(groups[name], item)
	}
	var offers []offer
	for _, name := range names {
		first := groups[name][0]
		if !isWebAddress(first.URL) {
			continue
		}
		var amounts []int64
		for _, item := range groups[name] {
			amounts = append(amounts, item.Price)
		}
		offers = append(offers, offer{first.Title, c.priceOf(amounts, code, language), first.Image, first.ImageAlt, first.URL})
	}
	return offers
}

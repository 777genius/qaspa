package domain

import "errors"

var (
	ErrBlockDAGInfoNotFound = errors.New("blockdag info not found")
	ErrCoinSupplyNotFound   = errors.New("coin supply not found")
	ErrNetworkInfoNotFound  = errors.New("network info not found")
)

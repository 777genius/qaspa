// GENERATED CODE - DO NOT MODIFY BY HAND
// coverage:ignore-file
// ignore_for_file: type=lint
// ignore_for_file: unused_element, deprecated_member_use, deprecated_member_use_from_same_package, use_function_type_syntax_for_parameters, unnecessary_const, avoid_init_to_null, invalid_override_different_default_values_named, prefer_expression_function_bodies, annotate_overrides, invalid_annotation_target, unnecessary_question_mark

part of 'claim_history_dto.dart';

// **************************************************************************
// FreezedGenerator
// **************************************************************************

// dart format off
T _$identity<T>(T value) => value;

/// @nodoc
mixin _$ClaimHistoryDto {

@JsonKey(name: 'claim_id') String get claimId;@JsonKey(name: 'transaction_id') String? get transactionId; int get amount;@JsonKey(name: 'amount_formatted') String get amountFormatted; String get status;@JsonKey(name: 'created_at') String get createdAt;
/// Create a copy of ClaimHistoryDto
/// with the given fields replaced by the non-null parameter values.
@JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
$ClaimHistoryDtoCopyWith<ClaimHistoryDto> get copyWith => _$ClaimHistoryDtoCopyWithImpl<ClaimHistoryDto>(this as ClaimHistoryDto, _$identity);

  /// Serializes this ClaimHistoryDto to a JSON map.
  Map<String, dynamic> toJson();


@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is ClaimHistoryDto&&(identical(other.claimId, claimId) || other.claimId == claimId)&&(identical(other.transactionId, transactionId) || other.transactionId == transactionId)&&(identical(other.amount, amount) || other.amount == amount)&&(identical(other.amountFormatted, amountFormatted) || other.amountFormatted == amountFormatted)&&(identical(other.status, status) || other.status == status)&&(identical(other.createdAt, createdAt) || other.createdAt == createdAt));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,claimId,transactionId,amount,amountFormatted,status,createdAt);

@override
String toString() {
  return 'ClaimHistoryDto(claimId: $claimId, transactionId: $transactionId, amount: $amount, amountFormatted: $amountFormatted, status: $status, createdAt: $createdAt)';
}


}

/// @nodoc
abstract mixin class $ClaimHistoryDtoCopyWith<$Res>  {
  factory $ClaimHistoryDtoCopyWith(ClaimHistoryDto value, $Res Function(ClaimHistoryDto) _then) = _$ClaimHistoryDtoCopyWithImpl;
@useResult
$Res call({
@JsonKey(name: 'claim_id') String claimId,@JsonKey(name: 'transaction_id') String? transactionId, int amount,@JsonKey(name: 'amount_formatted') String amountFormatted, String status,@JsonKey(name: 'created_at') String createdAt
});




}
/// @nodoc
class _$ClaimHistoryDtoCopyWithImpl<$Res>
    implements $ClaimHistoryDtoCopyWith<$Res> {
  _$ClaimHistoryDtoCopyWithImpl(this._self, this._then);

  final ClaimHistoryDto _self;
  final $Res Function(ClaimHistoryDto) _then;

/// Create a copy of ClaimHistoryDto
/// with the given fields replaced by the non-null parameter values.
@pragma('vm:prefer-inline') @override $Res call({Object? claimId = null,Object? transactionId = freezed,Object? amount = null,Object? amountFormatted = null,Object? status = null,Object? createdAt = null,}) {
  return _then(_self.copyWith(
claimId: null == claimId ? _self.claimId : claimId // ignore: cast_nullable_to_non_nullable
as String,transactionId: freezed == transactionId ? _self.transactionId : transactionId // ignore: cast_nullable_to_non_nullable
as String?,amount: null == amount ? _self.amount : amount // ignore: cast_nullable_to_non_nullable
as int,amountFormatted: null == amountFormatted ? _self.amountFormatted : amountFormatted // ignore: cast_nullable_to_non_nullable
as String,status: null == status ? _self.status : status // ignore: cast_nullable_to_non_nullable
as String,createdAt: null == createdAt ? _self.createdAt : createdAt // ignore: cast_nullable_to_non_nullable
as String,
  ));
}

}


/// Adds pattern-matching-related methods to [ClaimHistoryDto].
extension ClaimHistoryDtoPatterns on ClaimHistoryDto {
/// A variant of `map` that fallback to returning `orElse`.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case _:
///     return orElse();
/// }
/// ```

@optionalTypeArgs TResult maybeMap<TResult extends Object?>(TResult Function( _ClaimHistoryDto value)?  $default,{required TResult orElse(),}){
final _that = this;
switch (_that) {
case _ClaimHistoryDto() when $default != null:
return $default(_that);case _:
  return orElse();

}
}
/// A `switch`-like method, using callbacks.
///
/// Callbacks receives the raw object, upcasted.
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case final Subclass2 value:
///     return ...;
/// }
/// ```

@optionalTypeArgs TResult map<TResult extends Object?>(TResult Function( _ClaimHistoryDto value)  $default,){
final _that = this;
switch (_that) {
case _ClaimHistoryDto():
return $default(_that);}
}
/// A variant of `map` that fallback to returning `null`.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case _:
///     return null;
/// }
/// ```

@optionalTypeArgs TResult? mapOrNull<TResult extends Object?>(TResult? Function( _ClaimHistoryDto value)?  $default,){
final _that = this;
switch (_that) {
case _ClaimHistoryDto() when $default != null:
return $default(_that);case _:
  return null;

}
}
/// A variant of `when` that fallback to an `orElse` callback.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case _:
///     return orElse();
/// }
/// ```

@optionalTypeArgs TResult maybeWhen<TResult extends Object?>(TResult Function(@JsonKey(name: 'claim_id')  String claimId, @JsonKey(name: 'transaction_id')  String? transactionId,  int amount, @JsonKey(name: 'amount_formatted')  String amountFormatted,  String status, @JsonKey(name: 'created_at')  String createdAt)?  $default,{required TResult orElse(),}) {final _that = this;
switch (_that) {
case _ClaimHistoryDto() when $default != null:
return $default(_that.claimId,_that.transactionId,_that.amount,_that.amountFormatted,_that.status,_that.createdAt);case _:
  return orElse();

}
}
/// A `switch`-like method, using callbacks.
///
/// As opposed to `map`, this offers destructuring.
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case Subclass2(:final field2):
///     return ...;
/// }
/// ```

@optionalTypeArgs TResult when<TResult extends Object?>(TResult Function(@JsonKey(name: 'claim_id')  String claimId, @JsonKey(name: 'transaction_id')  String? transactionId,  int amount, @JsonKey(name: 'amount_formatted')  String amountFormatted,  String status, @JsonKey(name: 'created_at')  String createdAt)  $default,) {final _that = this;
switch (_that) {
case _ClaimHistoryDto():
return $default(_that.claimId,_that.transactionId,_that.amount,_that.amountFormatted,_that.status,_that.createdAt);}
}
/// A variant of `when` that fallback to returning `null`
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case _:
///     return null;
/// }
/// ```

@optionalTypeArgs TResult? whenOrNull<TResult extends Object?>(TResult? Function(@JsonKey(name: 'claim_id')  String claimId, @JsonKey(name: 'transaction_id')  String? transactionId,  int amount, @JsonKey(name: 'amount_formatted')  String amountFormatted,  String status, @JsonKey(name: 'created_at')  String createdAt)?  $default,) {final _that = this;
switch (_that) {
case _ClaimHistoryDto() when $default != null:
return $default(_that.claimId,_that.transactionId,_that.amount,_that.amountFormatted,_that.status,_that.createdAt);case _:
  return null;

}
}

}

/// @nodoc
@JsonSerializable()

class _ClaimHistoryDto implements ClaimHistoryDto {
  const _ClaimHistoryDto({@JsonKey(name: 'claim_id') required this.claimId, @JsonKey(name: 'transaction_id') this.transactionId, required this.amount, @JsonKey(name: 'amount_formatted') required this.amountFormatted, required this.status, @JsonKey(name: 'created_at') required this.createdAt});
  factory _ClaimHistoryDto.fromJson(Map<String, dynamic> json) => _$ClaimHistoryDtoFromJson(json);

@override@JsonKey(name: 'claim_id') final  String claimId;
@override@JsonKey(name: 'transaction_id') final  String? transactionId;
@override final  int amount;
@override@JsonKey(name: 'amount_formatted') final  String amountFormatted;
@override final  String status;
@override@JsonKey(name: 'created_at') final  String createdAt;

/// Create a copy of ClaimHistoryDto
/// with the given fields replaced by the non-null parameter values.
@override @JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
_$ClaimHistoryDtoCopyWith<_ClaimHistoryDto> get copyWith => __$ClaimHistoryDtoCopyWithImpl<_ClaimHistoryDto>(this, _$identity);

@override
Map<String, dynamic> toJson() {
  return _$ClaimHistoryDtoToJson(this, );
}

@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is _ClaimHistoryDto&&(identical(other.claimId, claimId) || other.claimId == claimId)&&(identical(other.transactionId, transactionId) || other.transactionId == transactionId)&&(identical(other.amount, amount) || other.amount == amount)&&(identical(other.amountFormatted, amountFormatted) || other.amountFormatted == amountFormatted)&&(identical(other.status, status) || other.status == status)&&(identical(other.createdAt, createdAt) || other.createdAt == createdAt));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,claimId,transactionId,amount,amountFormatted,status,createdAt);

@override
String toString() {
  return 'ClaimHistoryDto(claimId: $claimId, transactionId: $transactionId, amount: $amount, amountFormatted: $amountFormatted, status: $status, createdAt: $createdAt)';
}


}

/// @nodoc
abstract mixin class _$ClaimHistoryDtoCopyWith<$Res> implements $ClaimHistoryDtoCopyWith<$Res> {
  factory _$ClaimHistoryDtoCopyWith(_ClaimHistoryDto value, $Res Function(_ClaimHistoryDto) _then) = __$ClaimHistoryDtoCopyWithImpl;
@override @useResult
$Res call({
@JsonKey(name: 'claim_id') String claimId,@JsonKey(name: 'transaction_id') String? transactionId, int amount,@JsonKey(name: 'amount_formatted') String amountFormatted, String status,@JsonKey(name: 'created_at') String createdAt
});




}
/// @nodoc
class __$ClaimHistoryDtoCopyWithImpl<$Res>
    implements _$ClaimHistoryDtoCopyWith<$Res> {
  __$ClaimHistoryDtoCopyWithImpl(this._self, this._then);

  final _ClaimHistoryDto _self;
  final $Res Function(_ClaimHistoryDto) _then;

/// Create a copy of ClaimHistoryDto
/// with the given fields replaced by the non-null parameter values.
@override @pragma('vm:prefer-inline') $Res call({Object? claimId = null,Object? transactionId = freezed,Object? amount = null,Object? amountFormatted = null,Object? status = null,Object? createdAt = null,}) {
  return _then(_ClaimHistoryDto(
claimId: null == claimId ? _self.claimId : claimId // ignore: cast_nullable_to_non_nullable
as String,transactionId: freezed == transactionId ? _self.transactionId : transactionId // ignore: cast_nullable_to_non_nullable
as String?,amount: null == amount ? _self.amount : amount // ignore: cast_nullable_to_non_nullable
as int,amountFormatted: null == amountFormatted ? _self.amountFormatted : amountFormatted // ignore: cast_nullable_to_non_nullable
as String,status: null == status ? _self.status : status // ignore: cast_nullable_to_non_nullable
as String,createdAt: null == createdAt ? _self.createdAt : createdAt // ignore: cast_nullable_to_non_nullable
as String,
  ));
}


}

// dart format on
